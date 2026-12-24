import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { countryName } from '../../shared/countries.js';
import {
  DEFAULT_ROOM_ID,
  PASSWORD_MAX,
  PASSWORD_MIN,
  ROOM_GROUPS,
  ROOM_HINT_MAX,
  ROOM_NAME_MAX,
  ROOMS_LIMIT,
  type Room,
} from '../../shared/rooms.js';
import { can } from '../../shared/permissions.js';
import {
  canCustomize,
  canEnter,
  canGift,
  canRunRoom,
  canSanction,
  canWriteIn,
  needsPassword,
  SANCTION_MINUTES,
  type RoomPart,
} from '../../shared/rules.js';
import type { Look, ManagedRoom, Person, RoomControl, Sanction, SanctionKind } from '../../shared/types.js';
import { findPerson, rentalsOf, TODAY } from './economy.js';
import { note } from './audit.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { removeFiles, REPORTED } from './media.js';
import { demand, denied } from './policy.js';
import { PRESENT, PERSON } from './private.js';
import { allowed } from './terms.js';

const iso = (value: string | Date) => new Date(value).toISOString();

const ROOM = sql`r.id, r.name, r.category as "group", r.hint, r.aliases, r.flag, r.vip_only as "vipOnly", r.tenant_styles as "tenantStyles", r.locked, r.password_hash is not null as guarded`;
const ORDER = sql`r.position, r.created_at`;

export const readRooms = (): Promise<Room[]> =>
  query<Room>(sql`select ${ROOM} from rooms r where r.deleted_at is null order by ${ORDER}`);

export async function findRoom(id: string | null | undefined): Promise<Room | undefined> {
  if (!id) return undefined;
  return (await query<Room>(sql`select ${ROOM} from rooms r where r.id = ${id} and r.deleted_at is null`))[0];
}

/** Whether the room still asks this person for its password. */
export async function awaitsPassword(me: PersonRow, room: Room): Promise<boolean> {
  if (!needsPassword(me, room)) return false;
  const keys = await query(sql`
    select 1 as ok from room_keys where room_id = ${room.id} and person_id = ${me.id}::uuid and opened`);
  return keys.length === 0;
}

async function openRoom(me: PersonRow, value: unknown): Promise<Room> {
  const room = await findRoom(String(value));
  if (!room) throw new Refusal(422, 'room_gone');
  if (!canEnter(me, room)) throw new Refusal(422, 'vip_only');
  return room;
}

/** A room this person may be in, going by its rules, their rank, and its password. */
export async function assertRoom(me: PersonRow, value: unknown): Promise<Room> {
  const room = await openRoom(me, value);
  if (await awaitsPassword(me, room)) throw new Refusal(422, 'password_needed');
  return room;
}

const TRIES = 5;
/** Guests can come back under a new name, so tries are also counted for everyone at one address. */
const TRIES_PER_ADDRESS = 20;
const TRIES_WINDOW = sql.raw(`interval '10 minutes'`);
const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('base64url')}.${(await derive(password.normalize('NFKC'), salt, 32)).toString('base64url')}`;
}

async function matches(password: string, stored: string): Promise<boolean> {
  const [salt, expected] = stored.split('.').map((part) => Buffer.from(part, 'base64url'));
  return timingSafeEqual(await derive(password.normalize('NFKC'), salt, 32), expected);
}

/** Opens a room that has a password. Whoever got it right is not asked again until the password changes. */
export async function enterRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const room = await openRoom(me, body.room);
  if (!(await awaitsPassword(me, room))) return json({ opened: true });
  const password = cleanText(body.password, PASSWORD_MAX);
  // Counted before the password is looked at, so many tries at once cannot get past the limit.
  const [{ tries, nearby, hash }] = await query<{ tries: number; nearby: number; hash: string | null }>(sql`
    with counted as (
      insert into room_keys as k (room_id, person_id, tries) values (${room.id}, ${me.id}::uuid, 1)
      on conflict (room_id, person_id) do update set
        tries = case when k.tried_at < now() - ${TRIES_WINDOW} then 1 else k.tries + 1 end,
        tried_at = case when k.tried_at < now() - ${TRIES_WINDOW} then now() else k.tried_at end
      returning tries
    )
    select (select tries from counted) as tries, (select password_hash from rooms where id = ${room.id}) as hash,
      (select coalesce(sum(o.tries), 0)::int from room_keys o join people p on p.id = o.person_id
        where o.room_id = ${room.id} and p.last_ip = ${me.last_ip} and o.tried_at > now() - ${TRIES_WINDOW}) as nearby`);
  if (tries > TRIES || nearby >= TRIES_PER_ADDRESS) throw new Refusal(422, 'password_wait');
  if (hash && !(await matches(password, hash))) throw new Refusal(422, 'password_wrong');
  // Only while the password is still the one that was checked.
  await query(sql`
    update room_keys set opened = true, tries = 0 where room_id = ${room.id} and person_id = ${me.id}::uuid
      and exists (select 1 from rooms where id = ${room.id} and password_hash is not distinct from ${hash})`);
  return json({ opened: true });
}

/** The same, and not kicked or muted there. */
export async function assertMayWrite(me: PersonRow, value: unknown): Promise<string> {
  const room = await assertRoom(me, value);
  const roomId = room.id;
  if (me.role === 'owner') return roomId;
  if (!can(me, 'writeRoom')) throw denied(me, 'write_off');
  if (!canWriteIn(me, room)) throw new Refusal(422, 'room_locked');
  const active = await query<{ kind: SanctionKind }>(sql`
    select kind from room_sanctions where room_id in (${roomId}, '*') and person_id = ${me.id}::uuid and until > now()`);
  if (active.some(({ kind }) => kind === 'kick')) throw new Refusal(422, 'kicked');
  if (active.length > 0) throw new Refusal(422, 'muted');
  return roomId;
}

const EVERYWHERE = '*';

async function assertRuns(me: PersonRow, value: unknown): Promise<string> {
  const { id } = await assertRoom(me, value);
  if (!canRunRoom(me, id)) throw new Refusal(422, 'not_your_room');
  return id;
}

/** A room of which this person may change these parts. */
export async function assertMayCustomize(me: PersonRow, value: unknown, ...parts: RoomPart[]): Promise<Room> {
  const room = await assertRoom(me, value);
  if (!parts.every((part) => canCustomize(me, room, part))) {
    throw new Refusal(422, me.adminOf.includes(room.id) ? 'room_part_off' : 'not_your_room');
  }
  return room;
}

/** The part of the name rules that needs the other rooms. */
function assertFreeName(name: string, rooms: Room[], current: Room | null): void {
  if (!/[\p{L}\p{N}]/u.test(name)) throw new Refusal(400, 'bad_room_name');
  if (rooms.some((room) => room.name === name && room.id !== current?.id)) throw new Refusal(409, 'room_name_taken');
}
const cleanRoomName = (value: unknown) => cleanText(value, ROOM_NAME_MAX).replace(/\s+/g, ' ');
const renamed = (room: Room | null, name: string) => (room && room.name !== name ? `${room.name} ← ${name}` : name);

export async function renameRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const room = await assertMayCustomize(me, body.room, 'name');
  const name = cleanRoomName(body.name);
  assertFreeName(name, await readRooms(), room);
  if (me.role !== 'owner') await allowed(name);
  if (name !== room.name) {
    await query(sql`update rooms set name = ${name} where id = ${room.id}`);
    await note(me, 'roomEdited', { roomId: room.id, note: renamed(room, name) });
  }
  return json({ name });
}

/** Sets, changes or removes the password of a room. Everyone who opened it with the old one is asked again. */
export async function setRoomPassword(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const room = await assertMayCustomize(me, body.room, 'password');
  if (room.id === DEFAULT_ROOM_ID) throw new Refusal(422, 'main_room');
  const password = body.password === null ? null : cleanText(body.password, PASSWORD_MAX);
  if (password !== null && password.length < PASSWORD_MIN) throw new Refusal(400, 'short_password');
  const hash = password && (await hashPassword(password));
  await query(sql`
    with changed as (update rooms set password_hash = ${hash} where id = ${room.id} returning id),
      keys as (delete from room_keys where room_id = ${room.id}),
      seats as (delete from voice_seats where room_id = ${room.id} and ${hash !== null}::boolean)
    insert into operations (kind, actor_id, room_id, note)
    select ${hash ? 'roomGuarded' : 'roomUnguarded'}, ${me.id}::uuid, id, ${room.name} from changed`);
  return json({ guarded: hash !== null });
}

export async function readControl(me: PersonRow, room: string | null): Promise<Response> {
  const roomId = await assertRuns(me, room);
  const [sanctions, tenants, [rental]] = await Promise.all([
    query<{ person: Person; roomId: string; kind: SanctionKind; until: string | Date }>(sql`
      select ${PERSON}, s.room_id as "roomId", s.kind, s.until from room_sanctions s join people p on p.id = s.person_id
      where s.room_id in (${roomId}, ${can(me, 'sanction') ? EVERYWHERE : roomId}) and s.until > now() order by s.created_at desc limit 100`),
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

/** Kicks, mutes, or lifts either, in one room or in all of them. Works only on people below the caller, so never on the owner. */
export async function sanction(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  if (body.room === EVERYWHERE) demand(me, 'sanction');
  const roomId = body.room === EVERYWHERE ? EVERYWHERE : await assertRuns(me, body.room);
  const kind = body.kind as SanctionKind;
  const minutes = Number(body.minutes);
  if (kind !== 'kick' && kind !== 'mute') throw new Refusal(400, 'bad_request');
  const target = await findPerson(uuid(body.person));

  if (minutes === 0) {
    // Nobody lifts their own sanction, even in a room they run, or one placed on someone above them.
    if (!canSanction(me, target, roomId)) throw new Refusal(422, 'protected');
    const lifted = await query(sql`
      delete from room_sanctions s where s.room_id = ${roomId} and s.person_id = ${target.id}::uuid and s.kind = ${kind}
      returning 1 as ok`);
    if (lifted.length > 0) await note(me, 'lifted', { target: target.id, roomId, note: target.name });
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
      returning person_id, until
    ), noted as (
      insert into operations (kind, actor_id, target_id, room_id, until, note)
      select ${kind}, ${me.id}::uuid, person_id, ${roomId}, until, ${target.name} from placed
    )
    update people set room_id = null from placed
    where people.id = placed.person_id and ${roomId} in (people.room_id, '*') and ${kind === 'kick'}::boolean`);
  return json({ placed: true }, 201);
}

/** Keeps one message at the top of the room, replacing the one before. */
export async function pin(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const roomId = await assertRuns(me, body.room);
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
  const { id: roomId } = await assertRoom(me, body.room);
  const amount = Number(body.amount);
  if (!Number.isInteger(amount) || amount < 1) throw new Refusal(400, 'bad_points');
  const target = await findPerson(uuid(body.person));
  if (target.id === me.id || !canGift(me, target, roomId)) throw new Refusal(422, 'cannot_gift');

  // The limit is checked and spent by one row update, so two quick presses cannot both slip under it.
  const [paid] = await query<{ points: number }>(sql`
    with present as (
      select p.id from people p where p.id = ${target.id}::uuid and p.role not in ('guest', 'owner')
        and p.room_id = ${roomId} and ${PRESENT}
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

/** Every room with its tenant and look for whoever manages rooms; for a tenant, only the rooms they rent. */
export async function readManagedRooms(me: PersonRow): Promise<Response> {
  const all = can(me, 'rooms');
  if (!all && me.adminOf.length === 0) demand(me, 'rooms');
  type Row = Room & { tenant: Person | null; ends_at: string | Date | null; look: Look | null };
  const rows = await query<Row>(sql`
    select ${ROOM}, rent.ends_at,
      (select person from (select ${PERSON} from people p where p.id = rent.tenant_id) one) as tenant,
      (select json_build_object('color', l.color, 'imageId', l.image_id) from room_looks l where l.room_id = r.id) as look
    from rooms r left join room_rentals rent on rent.room_id = r.id and rent.ends_at > now()
    where r.deleted_at is null and (${all}::boolean or rent.tenant_id = ${me.id}::uuid) order by ${ORDER}`);
  return json({ rooms: rows.map(({ ends_at, ...room }): ManagedRoom => ({ ...room, rentEndsAt: ends_at && iso(ends_at) })) });
}

/** Opens a room, or changes one that is open. */
export async function saveRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'rooms');
  const name = cleanRoomName(body.name);
  const hint = cleanText(body.hint ?? '', ROOM_HINT_MAX);
  const group = ROOM_GROUPS.find(({ id }) => id === body.group)?.id;
  const flag = typeof body.flag === 'string' && countryName(body.flag) ? body.flag : null;
  const vipOnly = body.vipOnly === true;
  const tenantStyles = body.tenantStyles !== false;
  if (!group) throw new Refusal(400, 'bad_request');

  const rooms = await readRooms();
  const current = body.id === undefined ? null : rooms.find(({ id }) => id === body.id);
  if (current === undefined) throw new Refusal(422, 'room_gone');
  assertFreeName(name, rooms, current);
  if (current?.id === DEFAULT_ROOM_ID && vipOnly) throw new Refusal(422, 'main_room');
  if (!current && rooms.length >= ROOMS_LIMIT) throw new Refusal(422, 'too_many_rooms');

  const id = current?.id ?? `r-${randomUUID().slice(0, 13)}`;
  await query(sql`
    with saved as (
      insert into rooms (id, name, category, hint, flag, vip_only, tenant_styles)
      values (${id}, ${name}, ${group}, ${hint}, ${flag}, ${vipOnly}, ${tenantStyles})
      on conflict (id) do update set name = excluded.name, category = excluded.category, hint = excluded.hint,
        flag = excluded.flag, vip_only = excluded.vip_only, tenant_styles = excluded.tenant_styles
      returning id
    )
    insert into operations (kind, actor_id, room_id, note)
    select ${current ? 'roomEdited' : 'roomAdded'}, ${me.id}::uuid, id,
      ${renamed(current, name)} from saved`);
  return json({ id }, current ? 200 : 201);
}

/** Closes a room at once and ends its rental. The hourly cleanup deletes what was said and sent in it. */
export async function removeRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'rooms');
  if (body.id === DEFAULT_ROOM_ID) throw new Refusal(422, 'main_room');
  const removed = await query(sql`
    with gone as (
      update rooms set deleted_at = now() where id = ${String(body.id)} and deleted_at is null returning id, name
    ), rent as (
      delete from room_rentals where room_id in (select id from gone) returning room_id, tenant_id
    ), told as (
      insert into operations (kind, actor_id, target_id, room_id, note)
      select 'rentEnded', ${me.id}::uuid, tenant_id, room_id, (select name from gone) from rent
    ), left_room as (
      update people set room_id = null where room_id in (select id from gone)
    ), quiet as (
      update announcements set active = false where room_id in (select id from gone)
    )
    insert into operations (kind, actor_id, room_id, note)
    select 'roomRemoved', ${me.id}::uuid, id, name from gone returning id`);
  if (removed.length === 0) throw new Refusal(422, 'room_gone');
  return json({ removed: true });
}

/** Locks a room, so it can only be read, or opens it again. */
export async function lockRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'rooms');
  const locked = body.locked === true;
  const changed = await query(sql`
    with changed as (
      update rooms set locked = ${locked} where id = ${String(body.id)} and deleted_at is null and locked <> ${locked} returning id, name
    )
    insert into operations (kind, actor_id, room_id, note)
    select ${locked ? 'roomLocked' : 'roomOpened'}, ${me.id}::uuid, id, name from changed returning id`);
  if (changed.length === 0 && !(await findRoom(String(body.id)))) throw new Refusal(422, 'room_gone');
  return json({ locked });
}

/** Deletes everything said and sent in a room. Browsers that already show it drop it at their next request. */
export async function clearRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'rooms');
  const room = await findRoom(String(body.id));
  if (!room) throw new Refusal(422, 'room_gone');
  const [{ count }] = await query<{ count: number }>(sql`
    with gone as (
      delete from messages where room_id = ${room.id} returning id
    ), marked as (
      update rooms set cleared_at = now() where id = ${room.id}
    )
    select count(*)::int as count from gone`);
  await removeFiles(await query(sql`
    delete from media where purpose = 'room' and room_id = ${room.id} and not ${REPORTED}
      and not exists (select 1 from messages where media_id = media.id) returning id, chunks`));
  await note(me, 'roomCleared', { roomId: room.id, note: `${room.name} · ${count}` });
  return json({ cleared: count });
}
