import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { findRoom } from '../../shared/rooms.js';
import {
  ASSIGNABLE_ROLES,
  canChangePoints,
  canChangeRole,
  canManageMembers,
  DAILY_POINTS_MAX,
  DAY_ZONE,
  POINTS_STEP_MAX,
  TITLES,
} from '../../shared/rules.js';
import type { Award, Operation, OperationKind, Person, Rental, Role, Star, Subscriptions, Title } from '../../shared/types.js';
import { json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { PERSON } from './private.js';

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

/** Adds or takes points. The balance stops at zero, and the record keeps what really changed. */
export async function changePoints(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const step = Number(body.delta);
  if (!Number.isInteger(step) || step === 0 || Math.abs(step) > POINTS_STEP_MAX) throw new Refusal(400, 'bad_points');
  if (!canChangePoints(me, await findPerson(id))) throw new Refusal(422, 'owner_only');
  const [row] = await query<{ points: number }>(sql`
    with old as (
      select id, points from people where id = ${id}::uuid for update
    ), changed as (
      update people set points = least(greatest(old.points + ${step}::int, 0), 1000000) from old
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
  if (!ASSIGNABLE_ROLES.includes(role)) throw new Refusal(400, 'bad_request');
  const until = role === 'member' || body.until == null ? null : endDate(body.until);
  if (!canChangeRole(me, await findPerson(id))) throw new Refusal(422, 'owner_only');
  await closeExpired();
  await query(sql`
    with changed as (
      update people set role = ${role}, role_expires_at = ${until}::timestamptz
      where id = ${id}::uuid and role not in ('owner', 'guest') returning id
    )
    insert into operations (kind, actor_id, target_id, role, until)
    select 'rank', ${me.id}::uuid, id, ${role}, ${until}::timestamptz from changed`);
  return json({ role });
}

/** Gives a royal title, for good or until a date, or takes it back. */
export async function changeTitle(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const title = body.title as Title | null;
  if (title !== null && !(typeof title === 'string' && Object.hasOwn(TITLES, title))) throw new Refusal(400, 'bad_request');
  const until = title === null || body.until == null ? null : endDate(body.until);
  if (!canChangeRole(me, await findPerson(id))) throw new Refusal(422, 'owner_only');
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

/** Lets a room to a member, or renews and changes their current rental. */
export async function rentRoom(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  if (!canManageMembers(me.role)) throw new Refusal(422, 'owner_only');
  const room = findRoom(String(body.room));
  const daily = Number(body.dailyPoints);
  if (!room) throw new Refusal(400, 'bad_request');
  if (!Number.isInteger(daily) || daily < 0 || daily > DAILY_POINTS_MAX) throw new Refusal(400, 'bad_points');
  const until = endDate(body.until);
  const tenant = await findPerson(uuid(body.person));
  if (tenant.role === 'guest' || tenant.role === 'owner') throw new Refusal(422, 'cannot_rent');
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
  if (!canManageMembers(me.role)) throw new Refusal(422, 'owner_only');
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
  if (!canManageMembers(me.role)) throw new Refusal(422, 'owner_only');
  await closeExpired();
  const [ranks, titles, rentals] = await Promise.all([
    query<{ person: Person; role_expires_at: string | Date | null }>(sql`
      select ${PERSON}, p.role_expires_at from people p where p.role in ('vip', 'moderator', 'admin')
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

/** The record of points, gifts, ranks and rentals: everyone's for the owner, their own for a member. */
export async function readOperations(me: PersonRow, params: URLSearchParams): Promise<Response> {
  const all = params.get('scope') === 'all';
  if (all && !canManageMembers(me.role)) throw new Refusal(422, 'owner_only');
  const before = params.get('before');
  if (before && Number.isNaN(Date.parse(before))) throw new Refusal(400, 'bad_request');
  await closeExpired();
  type Row = {
    id: string;
    kind: OperationKind;
    actor: Person | null;
    target: Person;
    room_id: string | null;
    delta: number;
    balance: number | null;
    role: Role | null;
    title: Title | null;
    award: Award | null;
    until: string | Date | null;
    created_at: string | Date;
  };
  const rows = await query<Row>(sql`
    select o.id, o.kind, o.room_id, o.delta, o.balance, o.role, o.title, o.award, o.until, o.created_at,
      (select person from (select ${PERSON} from people p where p.id = o.actor_id) one) as actor,
      (select person from (select ${PERSON} from people p where p.id = o.target_id) two) as target
    from operations o
    where (${all}::boolean or ${me.id}::uuid in (o.target_id, o.actor_id))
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
