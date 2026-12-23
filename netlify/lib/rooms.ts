import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { canEnter, canGift, canRunRoom, canSanction, canStyleRoom, SANCTION_MINUTES } from '../../shared/rules.js';
import { findRoom } from '../../shared/rooms.js';
import type { Person, RoomControl, Sanction, SanctionKind } from '../../shared/types.js';
import { findPerson, rentalsOf, TODAY } from './economy.js';
import { json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { ONLINE, PERSON } from './private.js';

const iso = (value: string | Date) => new Date(value).toISOString();

/** The id of a room this person may be in, going by its rules and their rank. */
export function assertRoom(me: PersonRow, value: unknown): string {
  const room = findRoom(String(value));
  if (!room) throw new Refusal(400, 'bad_request');
  if (!canEnter(me, room)) throw new Refusal(422, 'vip_only');
  return room.id;
}

/** The same, and not kicked or muted there. */
export async function assertMayWrite(me: PersonRow, value: unknown): Promise<string> {
  const roomId = assertRoom(me, value);
  if (me.role === 'owner') return roomId;
  const active = await query<{ kind: SanctionKind }>(sql`
    select kind from room_sanctions where room_id = ${roomId} and person_id = ${me.id}::uuid and until > now()`);
  if (active.some(({ kind }) => kind === 'kick')) throw new Refusal(422, 'kicked');
  if (active.length > 0) throw new Refusal(422, 'muted');
  return roomId;
}

function assertRuns(me: PersonRow, value: unknown): string {
  const roomId = assertRoom(me, value);
  if (!canRunRoom(me, roomId)) throw new Refusal(422, 'not_your_room');
  return roomId;
}

/** The id of a room whose colour and background this person may change. */
export function assertMayStyle(me: PersonRow, value: unknown): string {
  const roomId = assertRoom(me, value);
  if (!canStyleRoom(me, roomId)) throw new Refusal(422, 'not_your_room');
  return roomId;
}

export async function readControl(me: PersonRow, room: string | null): Promise<Response> {
  const roomId = assertRuns(me, room);
  const [sanctions, tenants, [rental]] = await Promise.all([
    query<{ person: Person; kind: SanctionKind; until: string | Date }>(sql`
      select ${PERSON}, s.kind, s.until from room_sanctions s join people p on p.id = s.person_id
      where s.room_id = ${roomId} and s.until > now() order by s.created_at desc limit 100`),
    query<{ person: Person }>(sql`
      select ${PERSON} from room_rentals r join people p on p.id = r.tenant_id
      where r.room_id = ${roomId} and r.ends_at > now()`),
    rentalsOf({ room: roomId }),
  ]);
  return json({
    sanctions: sanctions.map((row): Sanction => ({ ...row, until: iso(row.until) })),
    tenant: tenants[0]?.person ?? null,
    rental: rental ?? null,
  } satisfies RoomControl);
}

/** Kicks, mutes, or lifts either. Works only on people below the caller in this room, so never on the owner. */
export async function sanction(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const roomId = assertRuns(me, body.room);
  const kind = body.kind as SanctionKind;
  const minutes = Number(body.minutes);
  if (kind !== 'kick' && kind !== 'mute') throw new Refusal(400, 'bad_request');
  const target = await findPerson(uuid(body.person));

  if (minutes === 0) {
    // Nobody lifts their own sanction, even in a room they run.
    if (target.id === me.id && me.role !== 'owner') throw new Refusal(422, 'protected');
    const lifted = await query(sql`
      delete from room_sanctions s where s.room_id = ${roomId} and s.person_id = ${target.id}::uuid and s.kind = ${kind}
      returning 1 as ok`);
    return json({ lifted: lifted.length > 0 });
  }
  if (!SANCTION_MINUTES.some((option) => option.minutes === minutes)) throw new Refusal(400, 'bad_request');
  if (!canSanction(me, target, roomId)) throw new Refusal(422, 'protected');
  await query(sql`
    with placed as (
      insert into room_sanctions (room_id, person_id, kind, until, by_id)
      select ${roomId}, id, ${kind}, now() + make_interval(mins => ${minutes}::int), ${me.id}::uuid
      from people where id = ${target.id}::uuid and role <> 'owner'
      on conflict (room_id, person_id, kind) do update
        set until = excluded.until, by_id = excluded.by_id, created_at = now()
      returning person_id
    )
    update people set room_id = null from placed
    where people.id = placed.person_id and people.room_id = ${roomId} and ${kind === 'kick'}::boolean`);
  return json({ placed: true }, 201);
}

/** Keeps one message at the top of the room, replacing the one before. */
export async function pin(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const roomId = assertRuns(me, body.room);
  if (body.message === null) {
    await query(sql`delete from room_pins where room_id = ${roomId}`);
    return json({ pinned: false });
  }
  const pinned = await query(sql`
    insert into room_pins (room_id, message_id, pinned_by)
    select room_id, id, ${me.id}::uuid from messages
    where id = ${uuid(body.message)}::uuid and room_id = ${roomId} and deleted_at is null
    on conflict (room_id) do update
      set message_id = excluded.message_id, pinned_by = excluded.pinned_by, created_at = now()
    returning room_id`);
  if (pinned.length === 0) throw new Refusal(404, 'not_found');
  return json({ pinned: true });
}

/** A room admin gives points to someone in their room, within the daily limit the owner set. */
export async function gift(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const roomId = assertRoom(me, body.room);
  const amount = Number(body.amount);
  if (!Number.isInteger(amount) || amount < 1) throw new Refusal(400, 'bad_points');
  const target = await findPerson(uuid(body.person));
  if (target.id === me.id || !canGift(me, target, roomId)) throw new Refusal(422, 'cannot_gift');

  // The limit is checked and spent by one row update, so two quick presses cannot both slip under it.
  const [paid] = await query<{ points: number }>(sql`
    with present as (
      select id from people where id = ${target.id}::uuid and role not in ('guest', 'owner')
        and room_id = ${roomId} and last_seen_at > now() - ${ONLINE}
    ), spent as (
      update room_rentals set granted_day = ${TODAY},
        granted_points = case when granted_day = ${TODAY} then granted_points else 0 end + ${amount}::int
      where room_id = ${roomId} and tenant_id = ${me.id}::uuid and ends_at > now()
        and case when granted_day = ${TODAY} then granted_points else 0 end + ${amount}::int <= daily_points
        and exists (select 1 from present)
      returning room_id
    ), paid as (
      update people set points = least(points + ${amount}::int, 1000000)
      where id = ${target.id}::uuid and exists (select 1 from spent) returning id, points
    ), noted as (
      insert into operations (kind, actor_id, target_id, room_id, delta, balance)
      select 'gift', ${me.id}::uuid, id, ${roomId}, ${amount}::int, points from paid
    )
    select points from paid`);
  if (!paid) {
    const [rental] = await rentalsOf({ room: roomId });
    const over = !rental || rental.usedToday + amount > rental.dailyPoints;
    throw new Refusal(422, over ? 'daily_limit' : 'not_in_room');
  }
  return json({ points: paid.points });
}
