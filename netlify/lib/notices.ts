import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { mentioned } from '../../shared/mentions.js';
import { foldArabic } from '../../shared/rooms.js';
import { can } from '../../shared/permissions.js';
import { canEnter, needsPassword, STORY_HOURS } from '../../shared/rules.js';
import type { Notice, Person } from '../../shared/types.js';
import { json } from './http.js';
import type { PersonRow } from './identity.js';
import { abilities } from './policy.js';
import { PRESENT, PERSON } from './private.js';
import { findRoom } from './rooms.js';

const MENTIONS_PER_MESSAGE = 10;
const iso = (value: string | Date) => new Date(value).toISOString();

/** Accepted friendships and talks, and friends' new stories. Read together with the others, but with a sound of their own. */
const FRIENDLY = sql`n.kind in ('friend', 'talk', 'story')`;

/** Every notice for one person: their own rows, what others did to their name, points, rank and rooms, and friends' stories of today. */
const noticesOf = (me: PersonRow) => sql`(
  select n.id, n.kind, n.actor_id, n.room_id, n.body, 0 as delta, null::text as role, null::text as title, null::text as award,
    null::timestamptz as until, n.created_at
  from notices n where n.person_id = ${me.id}::uuid
  union all
  select o.id, o.kind, o.actor_id, o.room_id, o.note, o.delta, o.role, o.title, o.award, o.until, o.created_at
  from operations o
  where o.target_id = ${me.id}::uuid and o.actor_id is distinct from ${me.id}::uuid
    and o.kind in ('grant', 'gift', 'renamed', 'rank', 'rankEnded', 'title', 'titleEnded', 'rent', 'rentEnded', 'frame', 'frameRemoved', 'award', 'awardEnded')
  union all
  select p.story_id, 'story', p.id, null, left(p.story_text, 160), 0, null, null, null, null, p.story_at
  from friendships f join people p on p.id = case when f.requester_id = ${me.id}::uuid then f.addressee_id else f.requester_id end
  where ${can(me, 'friends') && me.policy.features.stories}::boolean and f.accepted and ${me.id}::uuid in (f.requester_id, f.addressee_id)
    and p.story_at > now() - make_interval(hours => ${STORY_HOURS}::int)
    and not exists (select 1 from ignores where owner_id = ${me.id}::uuid and target_id = p.id)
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

async function newest(me: PersonRow, limit: number, which = sql`true`): Promise<Notice[]> {
  const rows = await query<NoticeRow>(sql`
    select n.*, n.created_at > (select notices_seen_at from people where id = ${me.id}::uuid) as unread,
      (select person from (select ${PERSON} from people p where p.id = n.actor_id) one) as actor
    from ${noticesOf(me)} n where ${which} order by n.created_at desc limit ${limit}`);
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

type Count = { unread: number; latest: Notice | null };

/** Unread notices and unread friendly ones. A guest has no friends' button, so everything counts together. */
export async function countNotices(me: PersonRow): Promise<{ notices: Count; friendNotices: Count }> {
  const friendly = me.role === 'guest' ? sql`false` : FRIENDLY;
  const [counts] = await query<{ others: number; friendly: number }>(sql`
    select count(*) filter (where not (${friendly}) and n.created_at > seen.notices_seen_at)::int as others,
      count(*) filter (where (${friendly}) and n.created_at > seen.friends_seen_at)::int as friendly
    from ${noticesOf(me)} n cross join (select notices_seen_at, friends_seen_at from people where id = ${me.id}::uuid) seen`);
  const latest = async (count: number, which: typeof FRIENDLY) => (count > 0 ? ((await newest(me, 1, which))[0] ?? null) : null);
  return {
    notices: { unread: counts.others, latest: await latest(counts.others, sql`not (${friendly})`) },
    friendNotices: { unread: counts.friendly, latest: await latest(counts.friendly, friendly) },
  };
}

/** The list, marked as read from the moment it is opened. */
export async function readNotices(me: PersonRow): Promise<Response> {
  const notices = await newest(me, 60);
  await query(sql`
    update people set friends_seen_at = now(), notices_seen_at = now() where id = ${me.id}::uuid`);
  return json({ notices });
}

/** Tells the people a room message calls by name. */
export async function noteMentions(me: PersonRow, messageId: string, roomId: string, text: string): Promise<void> {
  if (!text.includes('@')) return;
  const candidates = await query<{ person: Person; name_key: string; has_key: boolean }>(sql`
    select ${PERSON}, p.name_key,
      exists (select 1 from room_keys k where k.room_id = ${roomId} and k.person_id = p.id and k.opened) as has_key
    from people p
    where p.id <> ${me.id}::uuid and strpos(${foldArabic(text)}, '@' || p.name_key) > 0
      and (p.role <> 'guest' or (p.room_id = ${roomId} and ${PRESENT}))
      and not exists (select 1 from ignores where owner_id = p.id and target_id = ${me.id}::uuid)
    order by p.last_seen_at desc limit 100`);
  const called = mentioned(text, candidates.map((row) => row.name_key));
  const room = (await findRoom(roomId))!;
  const ids = candidates
    // The notice quotes the message, so it goes only to people who may read that room.
    .filter(({ person, name_key, has_key }) => called.has(name_key) && canEnter(person, room)
      && (has_key || !needsPassword({ ...person, can: abilities(person, me.policy) }, room)))
    .slice(0, MENTIONS_PER_MESSAGE)
    .map(({ person }) => person.id);
  if (ids.length === 0) return;
  await query(sql`
    insert into notices (person_id, kind, actor_id, room_id, message_id, body)
    select id::uuid, 'mention', ${me.id}::uuid, ${roomId}, ${messageId}::uuid, ${text.slice(0, 160)}
    from jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb) as id`);
}
