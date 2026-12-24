import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import {
  assignableRoles,
  canChangePoints,
  canChangeRole,
  canChangeTitle,
  canFrame,
  canRentTo,
  DAILY_POINTS_MAX,
  DAY_ZONE,
  FRAMES,
  NEW_MEMBER_POINTS,
  POINTS_MAX,
  POINTS_STEP_MAX,
  pointsCap,
  TITLES,
} from '../../shared/rules.js';
import { can } from '../../shared/permissions.js';
import type { Award, Operation, OperationKind, Person, Rental, Role, Star, Subscriptions, Title } from '../../shared/types.js';
import { json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { isNameTaken } from './people.js';
import { demand } from './policy.js';
import { PERSON } from './private.js';
import { findRoom } from './rooms.js';

const PAGE = 40;
const MAX_PERIOD_MS = 5 * 366 * 24 * 60 * 60_000;

export const TODAY = sql`to_char(now() at time zone ${DAY_ZONE}, 'YYYY-MM-DD')`;
const DAY_START = sql`date_trunc('day', now() at time zone ${DAY_ZONE}) at time zone ${DAY_ZONE}`;

const iso = (value: string | Date) => new Date(value).toISOString();

export async function findPerson(id: string): Promise<Person> {
  const [row] = await query<{ person: Person }>(sql`select ${PERSON} from people p where p.id = ${id}::uuid`);
  if (!row) throw new Refusal(404, 'not_found');
  return row.person;
}

/** An end date sent by the owner's browser. */
function endDate(value: unknown): string {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  if (Number.isNaN(time) || time <= Date.now() || time > Date.now() + MAX_PERIOD_MS) throw new Refusal(400, 'bad_date');
  return new Date(time).toISOString();
}

/**
 * Writes finished ranks and rentals into the records. Permissions do not wait for this:
 * every query already treats them as over from the moment they end.
 */
export async function closeExpired(): Promise<void> {
  await query(sql`
    with old as (
      select id, role, role_expires_at, title, title_expires_at,
        coalesce(role_expires_at <= now(), false) as rank_over, coalesce(title_expires_at <= now(), false) as title_over
      from people where role_expires_at <= now() or title_expires_at <= now() for update
    ), ended as (
      update people set
        role = case when old.rank_over then 'member' else people.role end,
        role_expires_at = case when old.rank_over then null else people.role_expires_at end,
        title = case when old.title_over then null else people.title end,
        title_expires_at = case when old.title_over then null else people.title_expires_at end
      from old where people.id = old.id returning old.*
    ), rents as (
      delete from room_rentals where ends_at <= now() returning room_id, tenant_id, ends_at
    )
    insert into operations (kind, target_id, room_id, role, title, until, created_at)
    select 'rankEnded', id, null, role, null, role_expires_at, role_expires_at from ended where rank_over
    union all
    select 'titleEnded', id, null, null, title, title_expires_at, title_expires_at from ended where title_over
    union all
    select 'rentEnded', tenant_id, room_id, null, null, ends_at, ends_at from rents`);
}

/**
 * Adds or takes points, or sets the balance and with it the level. It stops at zero, and the record keeps what really
 * changed. An administrator only adds, up to their cap, and spends nothing of their own.
 */
export async function changePoints(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const setting = body.to !== undefined;
  const step = Number(setting ? body.to : body.delta);
  const fits = setting ? step >= 0 && step <= POINTS_MAX : step !== 0 && Math.abs(step) <= POINTS_STEP_MAX;
  if (!Number.isInteger(step) || !fits) throw new Refusal(400, setting ? 'bad_level' : 'bad_points');
  const target = await findPerson(id);
  if (!canChangePoints(me, target)) throw new Refusal(422, target.role === 'owner' ? 'owner_untouchable' : 'staff_only');
  const cap = pointsCap(me);
  if (!can(me, 'allPoints') && ((setting ? step <= target.points : step < 0) || target.points >= cap)) throw new Refusal(422, 'points_cap');
  const [row] = await query<{ points: number }>(sql`
    with old as (
      select id, points from people where id = ${id}::uuid and role <> 'owner' for update
    ), changed as (
      update people set points = least(greatest(case when ${setting}::boolean then 0 else old.points end + ${step}::int, 0), ${cap}::int) from old
      where people.id = old.id returning people.id, people.points, people.points - old.points as delta
    ), noted as (
      insert into operations (kind, actor_id, target_id, delta, balance)
      select 'grant', ${me.id}::uuid, id, delta, points from changed where delta <> 0
    )
    select points from changed`);
  return json({ points: row.points });
}

/** Gives a rank, for good or until a date. */
export async function changeRole(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const role = body.role as Role;
  const until = role === 'member' || role === 'guest' || body.until == null ? null : endDate(body.until);
  const target = await findPerson(id);
  if (!canChangeRole(me, target)) throw new Refusal(422, target.role === 'owner' ? 'owner_untouchable' : 'staff_only');
  if (!assignableRoles(me).includes(role)) throw new Refusal(400, 'bad_request');
  await closeExpired();
  let changed: unknown[];
  try {
    changed = await query(sql`
      with old as (
        select id, name, name_key, role, points from people where id = ${id}::uuid and role <> 'owner' for update
      ), changed as (
        update people set role = ${role}, role_expires_at = ${until}::timestamptz,
          points = case when old.role = 'guest' and ${role !== 'guest'}::boolean then greatest(old.points, ${NEW_MEMBER_POINTS}::int) else old.points end,
          title = case when ${role === 'guest'}::boolean then null else people.title end,
          title_expires_at = case when ${role === 'guest'}::boolean then null else people.title_expires_at end
        from old where people.id = old.id
          and (${role !== 'guest'}::boolean or not exists (select 1 from people o where o.name_key = old.name_key and o.id <> old.id and o.role <> 'guest'))
        returning people.id, old.name, people.points, people.points - old.points as added
      ), started as (
        insert into operations (kind, target_id, delta, balance) select 'welcome', id, added, points from changed where added > 0
      )
      insert into operations (kind, actor_id, target_id, role, until, note)
      select 'rank', ${me.id}::uuid, id, ${role}, ${until}::timestamptz, name from changed returning id`);
  } catch (error) {
    // A guest may share a member's name until they become a member.
    if (isNameTaken(error)) throw new Refusal(409, 'name_taken');
    throw error;
  }
  if (changed.length === 0) throw new Refusal(409, 'name_taken');
  return json({ role });
}

/** Gives a royal title, for good or until a date, or takes it back. */
export async function changeTitle(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const title = body.title as Title | null;
  if (title !== null && !(typeof title === 'string' && Object.hasOwn(TITLES, title))) throw new Refusal(400, 'bad_request');
  const until = title === null || body.until == null ? null : endDate(body.until);
  const target = await findPerson(id);
  if (!canChangeTitle(me, target)) throw new Refusal(422, target.role === 'guest' ? 'title_guest' : 'staff_only');
  await closeExpired();
  await query(sql`
    with old as (
      select id, title from people where id = ${id}::uuid and role not in ('owner', 'guest') for update
    ), changed as (
      update people set title = ${title}, title_expires_at = ${until}::timestamptz from old
      where people.id = old.id returning old.id, old.title as before
    )
    insert into operations (kind, actor_id, target_id, title, until)
    select case when ${title}::text is null then 'titleEnded' else 'title' end, ${me.id}::uuid, id,
      coalesce(${title}::text, before), ${until}::timestamptz
    from changed where coalesce(${title}::text, before) is not null`);
  return json({ title });
}

/** Puts a frame around someone's picture, or takes it off. It has no end date. */
export async function changeFrame(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const { frame } = body;
  if (frame !== null && !(typeof frame === 'string' && Object.hasOwn(FRAMES, frame))) throw new Refusal(400, 'bad_request');
  const target = await findPerson(id);
  if (!canFrame(me, target)) throw new Refusal(422, target.role === 'guest' ? 'title_guest' : 'owner_only');
  await query(sql`
    with old as (
      select id, frame from people where id = ${id}::uuid and role not in ('owner', 'guest') for update
    ), changed as (
      update people set frame = ${frame} from old
      where people.id = old.id and old.frame is distinct from ${frame}::text returning old.id, old.frame as before
    )
    insert into operations (kind, actor_id, target_id, note)
    select case when ${frame}::text is null then 'frameRemoved' else 'frame' end, ${me.id}::uuid, id,
      ${JSON.stringify(FRAMES)}::jsonb ->> coalesce(${frame}::text, before) from changed`);
  return json({ frame });
}

/** Lets a room to a member, or renews and changes their current rental. */
export async function rentRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'rooms');
  const room = await findRoom(String(body.room));
  const daily = Number(body.dailyPoints);
  if (!room) throw new Refusal(400, 'bad_request');
  if (!Number.isInteger(daily) || daily < 0 || daily > DAILY_POINTS_MAX) throw new Refusal(400, 'bad_points');
  const until = endDate(body.until);
  const tenant = await findPerson(uuid(body.person));
  if (!canRentTo(me, tenant)) throw new Refusal(422, 'cannot_rent');
  await closeExpired();
  const rented = await query(sql`
    with rented as (
      insert into room_rentals as r (room_id, tenant_id, daily_points, ends_at)
      values (${room.id}, ${tenant.id}::uuid, ${daily}::int, ${until}::timestamptz)
      on conflict (room_id) do update set daily_points = excluded.daily_points, ends_at = excluded.ends_at
        where r.tenant_id = excluded.tenant_id
      returning room_id, tenant_id, ends_at
    ), noted as (
      insert into operations (kind, actor_id, target_id, room_id, until)
      select 'rent', ${me.id}::uuid, tenant_id, room_id, ends_at from rented
    )
    select room_id from rented`);
  if (rented.length === 0) throw new Refusal(409, 'room_rented');
  return json({ rented: true }, 201);
}

export async function endRental(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'rooms');
  await query(sql`
    with gone as (delete from room_rentals where room_id = ${String(body.room)} returning room_id, tenant_id)
    insert into operations (kind, actor_id, target_id, room_id)
    select 'rentEnded', ${me.id}::uuid, tenant_id, room_id from gone`);
  return json({ ended: true });
}

interface RentalRow {
  room_id: string;
  ends_at: string | Date;
  daily_points: number;
  used: number;
}
const RENTAL = sql`r.room_id, r.ends_at, r.daily_points,
  case when r.granted_day = ${TODAY} then r.granted_points else 0 end as used`;
const toRental = (row: RentalRow): Rental => ({
  roomId: row.room_id,
  endsAt: iso(row.ends_at),
  dailyPoints: row.daily_points,
  usedToday: row.used,
});

export async function rentalsOf(where: { tenant: string } | { room: string }): Promise<Rental[]> {
  const filter = 'tenant' in where ? sql`r.tenant_id = ${where.tenant}::uuid` : sql`r.room_id = ${where.room}`;
  const rows = await query<RentalRow>(
    sql`select ${RENTAL} from room_rentals r where ${filter} and r.ends_at > now() order by r.ends_at`
  );
  return rows.map(toRental);
}

/** Every rank above member and every rental, soonest to end first. */
export async function readSubscriptions(me: PersonRow): Promise<Response> {
  if (!can(me, 'roles')) demand(me, 'rooms');
  await closeExpired();
  const [ranks, titles, rentals] = await Promise.all([
    query<{ person: Person; role_expires_at: string | Date | null }>(sql`
      select ${PERSON}, p.role_expires_at from people p where p.role in ('vip', 'moderator', 'admin', 'advisor', 'coowner')
      order by p.role_expires_at nulls last, p.name limit 200`),
    query<{ person: Person; title_expires_at: string | Date | null }>(sql`
      select ${PERSON}, p.title_expires_at from people p where p.title is not null
      order by p.title_expires_at nulls last, p.name limit 200`),
    query<RentalRow & { person: Person }>(sql`
      select ${PERSON}, ${RENTAL} from room_rentals r join people p on p.id = r.tenant_id order by r.ends_at`),
  ]);
  return json({
    ranks: ranks.map(({ person, role_expires_at: end }) => ({ person, endsAt: end && iso(end) })),
    titles: titles.map(({ person, title_expires_at: end }) => ({ person, endsAt: end && iso(end) })),
    rentals: rentals.map(({ person, ...row }) => ({ ...toRental(row), person })),
  } satisfies Subscriptions);
}

/** Which lines of the record each filter shows. */
const LOG_FILTERS: Record<string, OperationKind[]> = {
  ranks: ['rank', 'rankEnded', 'title', 'titleEnded', 'award', 'awardEnded', 'frame', 'frameRemoved', 'rent', 'rentEnded'],
  points: ['welcome', 'grant', 'gift'],
  sanctions: ['kick', 'mute', 'lifted', 'ban', 'unban', 'banIp', 'unbanIp', 'bot'],
  messages: ['erased', 'chatCleared', 'roomCleared', 'watch', 'news', 'newsRemoved', 'reportClosed'],
  names: ['rename', 'renamed'],
  rooms: ['roomAdded', 'roomEdited', 'roomRemoved', 'roomLocked', 'roomOpened', 'roomCleared', 'roomStyled', 'roomGuarded', 'roomUnguarded'],
  settings: ['policy', 'terms', 'radio', 'tones', 'entry', 'app', 'guestsCleaned'],
};
/** What a member sees of their own record. */
const PERSONAL: OperationKind[] = [...LOG_FILTERS.ranks, ...LOG_FILTERS.points, ...LOG_FILTERS.names];
/** Only the first owner reads who looked into private chats. */
const DISCREET: OperationKind[] = ['watch', 'chatCleared'];
const kinds = (list: OperationKind[]) => sql`(select jsonb_array_elements_text(${JSON.stringify(list)}::jsonb))`;

/** The record: everyone's for those who may audit, their own for a member. */
export async function readOperations(me: PersonRow, params: URLSearchParams): Promise<Response> {
  const all = params.get('scope') === 'all';
  if (all) demand(me, 'audit');
  const filter = params.get('filter');
  if (filter && !Object.hasOwn(LOG_FILTERS, filter)) throw new Refusal(400, 'bad_request');
  const before = params.get('before');
  if (before && Number.isNaN(Date.parse(before))) throw new Refusal(400, 'bad_request');
  await closeExpired();
  type Row = {
    id: string;
    kind: OperationKind;
    actor: Person | null;
    target: Person | null;
    room_id: string | null;
    delta: number;
    balance: number | null;
    role: Role | null;
    title: Title | null;
    award: Award | null;
    until: string | Date | null;
    note: string;
    created_at: string | Date;
  };
  const rows = await query<Row>(sql`
    select o.id, o.kind, o.room_id, o.delta, o.balance, o.role, o.title, o.award, o.until, o.note, o.created_at,
      (select person from (select ${PERSON} from people p where p.id = o.actor_id) one) as actor,
      (select person from (select ${PERSON} from people p where p.id = o.target_id) two) as target
    from operations o
    where (${all}::boolean or (o.target_id is not null and ${me.id}::uuid in (o.target_id, o.actor_id) and o.kind in ${kinds(PERSONAL)}))
      and (${filter === null}::boolean or o.kind in ${kinds(filter ? LOG_FILTERS[filter] : [])})
      and (${can(me, 'watch')}::boolean or o.kind not in ${kinds(DISCREET)})
      and (${before}::timestamptz is null or o.created_at < ${before}::timestamptz)
    order by o.created_at desc limit ${PAGE}`);
  const operations: Operation[] = rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    actor: row.actor,
    target: row.target,
    roomId: row.room_id,
    delta: row.delta,
    balance: row.balance,
    role: row.role,
    title: row.title,
    award: row.award,
    until: row.until && iso(row.until),
    note: row.note,
    createdAt: iso(row.created_at),
  }));
  return json({ operations, more: rows.length === PAGE });
}

/** The three members who gained the most points today, corrections included. */
export async function readStars(): Promise<Star[]> {
  return query<Star>(sql`
    select ${PERSON}, sum(o.delta)::int as points from operations o join people p on p.id = o.target_id
    where o.kind in ('grant', 'gift') and o.created_at >= ${DAY_START}
    group by p.id having sum(o.delta) > 0
    order by sum(o.delta) desc, max(o.created_at) limit 3`);
}
