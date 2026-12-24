import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { mentioned } from '../../shared/mentions.js';
import { findRoom, foldArabic } from '../../shared/rooms.js';
import { canEnter } from '../../shared/rules.js';
import type { Notice, Person } from '../../shared/types.js';
import { json } from './http.js';
import type { PersonRow } from './identity.js';
import { ONLINE, PERSON } from './private.js';

const MENTIONS_PER_MESSAGE = 10;
const iso = (value: string | Date) => new Date(value).toISOString();

/** Every notice for one person: their own rows, and what others did to their points, rank and rooms. */
const noticesOf = (id: string) => sql`(
  select n.id, n.kind, n.actor_id, n.room_id, n.body, 0 as delta, null::text as role, null::text as title, null::text as award,
    null::timestamptz as until, n.created_at
  from notices n where n.person_id = ${id}::uuid
  union all
  select o.id, o.kind, o.actor_id, o.room_id, '', o.delta, o.role, o.title, o.award, o.until, o.created_at
  from operations o
  where o.target_id = ${id}::uuid and o.actor_id is distinct from ${id}::uuid and o.kind not in ('welcome', 'rename')
)`;

interface NoticeRow {
  id: string;
  kind: Notice['kind'];
  actor: Person | null;
  room_id: string | null;
  body: string;
  delta: number;
  role: Notice['role'];
  title: Notice['title'];
  award: Notice['award'];
  until: string | Date | null;
  created_at: string | Date;
  unread: boolean;
}

async function newest(id: string, limit: number): Promise<Notice[]> {
  const rows = await query<NoticeRow>(sql`
    select n.*, n.created_at > (select notices_seen_at from people where id = ${id}::uuid) as unread,
      (select person from (select ${PERSON} from people p where p.id = n.actor_id) one) as actor
    from ${noticesOf(id)} n order by n.created_at desc limit ${limit}`);
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    actor: row.actor,
    roomId: row.room_id,
    text: row.body,
    delta: row.delta,
    role: row.role,
    title: row.title,
    award: row.award,
    until: row.until && iso(row.until),
    createdAt: iso(row.created_at),
    unread: row.unread,
  }));
}

export async function countNotices(me: PersonRow): Promise<{ unread: number; latest: Notice | null }> {
  const [{ unread }] = await query<{ unread: number }>(sql`
    select count(*)::int as unread from ${noticesOf(me.id)} n
    where n.created_at > (select notices_seen_at from people where id = ${me.id}::uuid)`);
  return { unread, latest: unread > 0 ? ((await newest(me.id, 1))[0] ?? null) : null };
}

/** The list, marked as read from the moment it is opened. */
export async function readNotices(me: PersonRow): Promise<Response> {
  const notices = await newest(me.id, 60);
  await query(sql`update people set notices_seen_at = now() where id = ${me.id}::uuid`);
  return json({ notices });
}

/** Tells the people a room message calls by name. */
export async function noteMentions(me: PersonRow, messageId: string, roomId: string, text: string): Promise<void> {
  if (!text.includes('@')) return;
  const candidates = await query<{ person: Person; name_key: string }>(sql`
    select ${PERSON}, p.name_key from people p
    where p.id <> ${me.id}::uuid and strpos(${foldArabic(text)}, '@' || p.name_key) > 0
      and (p.role <> 'guest' or (p.room_id = ${roomId} and p.last_seen_at > now() - ${ONLINE}))
      and not exists (select 1 from ignores where owner_id = p.id and target_id = ${me.id}::uuid)
    order by p.last_seen_at desc limit 100`);
  const called = mentioned(text, candidates.map((row) => row.name_key));
  const room = findRoom(roomId)!;
  const ids = candidates
    // The notice quotes the message, so it goes only to people who may read that room.
    .filter(({ person, name_key }) => called.has(name_key) && canEnter(person, room))
    .slice(0, MENTIONS_PER_MESSAGE)
    .map(({ person }) => person.id);
  if (ids.length === 0) return;
  await query(sql`
    insert into notices (person_id, kind, actor_id, room_id, message_id, body)
    select id::uuid, 'mention', ${me.id}::uuid, ${roomId}, ${messageId}::uuid, ${text.slice(0, 160)}
    from jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) as id`);
}
