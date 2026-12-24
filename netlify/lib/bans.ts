import { isIP } from 'node:net';
import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { can } from '../../shared/permissions.js';
import { BAN_MINUTES, canBan, canBanIp, REASON_MAX } from '../../shared/rules.js';
import type { Access, Ban, Person, Role } from '../../shared/types.js';
import { findPerson } from './economy.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { demand } from './policy.js';
import { PERSON } from './private.js';

const ACTIVE = sql`b.lifted_at is null and (b.until is null or b.until > now())`;
const iso = (value: string | Date) => new Date(value).toISOString();

/**
 * An address in the form it is stored and compared in, or null. An IPv6 connection changes the second half of
 * its address all the time, so only the network it belongs to is kept.
 */
export function networkOf(address: string | undefined): string | null {
  const ip = address?.trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '').replace(/(%.*|\/\d+)$/, '') ?? '';
  const version = isIP(ip);
  if (version !== 6) return version === 4 ? ip : null;
  const [head, tail] = ip.split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const groups = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end];
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
}

/**
 * Refuses a banned address or account. The owner never gets here, and an address ban placed by someone else does
 * not reach another owner: authority works downwards only.
 */
export async function assertNotBanned(ip: string | null, person: { id: string; role: Role } | null): Promise<void> {
  const [ban] = await query<{ until: string | Date | null }>(sql`
    select b.until from bans b where ${ACTIVE} and (
      (b.ip is null and b.person_id = ${person?.id ?? null}::uuid)
      or (b.ip = ${ip} and (${person?.role !== 'coowner'}::boolean or exists (select 1 from people o where o.id = b.by_id and o.role = 'owner'))))
    order by b.until desc nulls first limit 1`);
  if (ban) throw new Refusal(422, 'banned', { until: ban.until && iso(ban.until) });
}

/**
 * Bans an address (`only: 'ip'` with a person bans the one they last used), or a person's account together with
 * their address when the caller may ban addresses. A new ban replaces the one before.
 */
export async function ban(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const minutes = Number(body.minutes);
  if (!BAN_MINUTES.some((option) => option.minutes === minutes)) throw new Refusal(400, 'bad_request');
  const reason = cleanText(body.reason ?? '', REASON_MAX);
  const account = body.person !== undefined && body.only !== 'ip';
  demand(me, account ? 'ban' : 'banIp');

  let ip: string | null = null;
  let person: Person | null = null;
  if (body.person !== undefined) {
    person = await findPerson(uuid(body.person));
    if (!(account ? canBan : canBanIp)(me, person)) throw new Refusal(422, 'protected');
    const [row] = await query<{ last_ip: string | null }>(sql`select last_ip from people where id = ${person.id}::uuid`);
    if (can(me, 'banIp')) ip = row.last_ip;
    if (!account && !ip) throw new Refusal(422, 'no_ip');
  } else {
    ip = networkOf(String(body.ip ?? ''));
    if (!ip) throw new Refusal(400, 'bad_ip');
  }
  // The owner's address is never recorded, so this stops only others from shutting themselves out.
  if (ip && ip === me.last_ip) {
    if (!account) throw new Refusal(422, 'own_ip');
    ip = null;
  }

  const name = person?.name ?? '';
  const id = person?.id ?? null;
  const until = sql`case when ${minutes}::int > 0 then now() + make_interval(mins => ${minutes}::int) end`;
  await query(sql`
    with replaced as (
      update bans b set lifted_at = now()
      where ${ACTIVE} and (b.ip = ${ip} or (${account}::boolean and b.ip is null and b.person_id = ${id}::uuid))
    ), wanted as (
      select null::text as ip where ${account}::boolean
      union all select ${ip}::text where ${ip !== null}::boolean
    ), placed as (
      insert into bans (ip, person_id, name, reason, until, by_id)
      select ip, ${id}::uuid, ${name}, ${reason}, ${until}, ${me.id}::uuid from wanted returning ip, until
    ), noted as (
      insert into operations (kind, actor_id, note, until)
      select case when ip is null then 'ban' else 'banIp' end, ${me.id}::uuid,
        concat_ws(' · ', nullif(${name}::text, ''), ip, nullif(${reason}::text, '')), until from placed
    ), silenced as (
      delete from voice_seats where person_id in (
        select id from people where role not in ('owner', 'coowner') and (last_ip = ${ip} or (${account}::boolean and id = ${id}::uuid)))
    )
    update people set room_id = null, last_seen_at = least(last_seen_at, now() - interval '1 minute')
    where role not in ('owner', 'coowner') and (last_ip = ${ip} or (${account}::boolean and id = ${id}::uuid))`);
  return json({ banned: true, ip }, 201);
}

export async function liftBan(me: PersonRow, id: string): Promise<Response> {
  const [found] = await query<{ ip: string | null }>(sql`select b.ip from bans b where b.id = ${id}::uuid and ${ACTIVE}`);
  demand(me, found?.ip === null ? 'ban' : 'unbanIp');
  const lifted = await query(sql`
    with lifted as (
      update bans b set lifted_at = now() where b.id = ${id}::uuid and ${ACTIVE} returning b.ip, b.name
    )
    insert into operations (kind, actor_id, note)
    select case when ip is null then 'unban' else 'unbanIp' end, ${me.id}::uuid, concat_ws(' · ', nullif(name, ''), ip) from lifted returning id`);
  if (lifted.length === 0) throw new Refusal(404, 'not_found');
  return json({ lifted: true });
}

export async function readBans(me: PersonRow): Promise<Response> {
  if (!can(me, 'ban') && !can(me, 'banIp')) demand(me, 'unbanIp');
  type Row = Omit<Ban, 'until' | 'createdAt'> & { until: string | Date | null; created_at: string | Date };
  const rows = await query<Row>(sql`
    select b.id, b.ip, b.name, b.reason, b.until, b.created_at,
      (select person from (select ${PERSON} from people p where p.id = b.person_id) one) as person
    from bans b where ${ACTIVE} order by b.created_at desc limit 300`);
  return json({
    bans: rows.map(({ created_at, until, ...row }): Ban => ({ ...row, until: until && iso(until), createdAt: iso(created_at) })),
  });
}

/** Where someone connects from and every ban that holds them, for whoever may ban. */
export async function readAccess(id: string): Promise<Access> {
  type Row = { ip: string | null; shared: number; bans: Access['bans'] };
  const [row] = await query<Row>(sql`
    select p.last_ip as ip,
      (select count(*)::int from people o where o.last_ip = p.last_ip and o.id <> p.id and o.role <> 'owner') as shared,
      (select coalesce(json_agg(json_build_object('id', b.id, 'ip', b.ip, 'reason', b.reason, 'until', b.until) order by b.created_at desc), '[]')
        from bans b where ${ACTIVE} and (b.person_id = p.id or b.ip = p.last_ip)) as bans
    from people p where p.id = ${id}::uuid`);
  return {
    ip: row?.ip ?? null,
    sharedBy: row?.shared ?? 0,
    bans: (row?.bans ?? []).map((ban) => ({ ...ban, until: ban.until && iso(ban.until) })),
  };
}
