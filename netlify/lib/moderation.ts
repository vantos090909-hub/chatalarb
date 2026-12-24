import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import {
  ANNOUNCEMENT_DAYS,
  ANNOUNCEMENT_MAX,
  canAnnounceIn,
  canRemoveNews,
  REASON_MAX,
  REPORTED_MESSAGES,
  TENANT_NEWS_PER_DAY,
} from '../../shared/rules.js';
import { can } from '../../shared/permissions.js';
import type { Announcement, Audience, Person, Report, ReportedMessage, ReportSource } from '../../shared/types.js';
import { note } from './audit.js';
import { between, iso } from './chat.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { removeMedia } from './media.js';
import { demand } from './policy.js';
import { PERSON } from './private.js';
import { assertRoom } from './rooms.js';
import { allowed } from './terms.js';

const REPORTS_PER_HOUR = 10;

/**
 * Files an abuse report with a copy of the last messages. The server reads them itself,
 * so a reporter cannot alter what was said or report a conversation they are not part of.
 */
export async function sendReport(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const target = uuid(body.person);
  const source = body.source as ReportSource;
  const reason = cleanText(body.reason ?? '', REASON_MAX);
  if (target === me.id || (source !== 'room' && source !== 'private')) throw new Refusal(400, 'bad_request');
  const roomId = source === 'room' ? (await assertRoom(me, body.roomId)).id : null;

  const [recent] = await query<{ count: number }>(sql`
    select count(*)::int as count from reports
    where reporter_id = ${me.id}::uuid and created_at > now() - interval '1 hour'`);
  if (recent.count >= REPORTS_PER_HOUR) throw new Refusal(429, 'slow_down');

  const where = roomId
    ? sql`m.room_id = ${roomId} and m.sender_id = ${target}::uuid`
    : between(me.id, target);
  type Row = {
    id: string;
    sender_id: string;
    sender_name: string;
    kind: ReportedMessage['kind'];
    body: string;
    media_id: string | null;
    created_at: string | Date;
  };
  const rows = await query<Row>(sql`
    select m.id, m.sender_id, p.name as sender_name, m.kind, m.body, m.media_id, m.created_at
    from messages m join people p on p.id = m.sender_id
    where ${where} and m.deleted_at is null
    order by m.created_at desc limit ${REPORTED_MESSAGES}`);
  if (rows.length === 0) throw new Refusal(422, 'nothing_to_report');

  const messages: ReportedMessage[] = rows.reverse().map((row) => ({
    id: row.id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    kind: row.kind,
    body: row.body,
    mediaId: row.media_id,
    createdAt: iso(row.created_at),
  }));
  const files = messages.flatMap(({ mediaId }) => mediaId ?? []);
  const sent = await query(sql`
    insert into reports (reporter_id, target_id, source, room_id, reason, messages, media_ids)
    values (${me.id}::uuid, ${target}::uuid, ${source}, ${roomId}, ${reason}, ${JSON.stringify(messages)}::jsonb,
      array(select jsonb_array_elements_text(${JSON.stringify(files)}::jsonb)::uuid))
    on conflict do nothing returning id`);
  if (sent.length === 0) throw new Refusal(409, 'already_reported');
  return json({ sent: true }, 201);
}

export async function readReports(me: PersonRow): Promise<Response> {
  demand(me, 'reports');
  type Row = {
    id: string;
    source: ReportSource;
    room_id: string | null;
    reason: string;
    messages: ReportedMessage[];
    created_at: string | Date;
    reporter: Person;
    target: Person;
  };
  // Staff do not see reports about themselves; the owner sees everything.
  const rows = await query<Row>(sql`
    select r.id, r.source, r.room_id, r.reason, r.messages, r.created_at,
      (select person from (select ${PERSON} from people p where p.id = r.reporter_id) one) as reporter,
      (select person from (select ${PERSON} from people p where p.id = r.target_id) two) as target
    from reports r
    where r.resolved_at is null and (${me.role === 'owner'}::boolean or r.target_id <> ${me.id}::uuid)
    order by r.created_at desc limit 50`);
  const reports: Report[] = rows.map((row) => ({
    id: row.id,
    source: row.source,
    roomId: row.room_id,
    reason: row.reason,
    messages: row.messages,
    createdAt: iso(row.created_at),
    reporter: row.reporter,
    target: row.target,
  }));
  return json({ reports });
}

/** Closes a report and drops the files that were kept only for it. */
export async function closeReport(me: PersonRow, id: string): Promise<Response> {
  demand(me, 'reports');
  const [closed] = await query<{ files: string[] }>(sql`
    update reports set resolved_at = now(), resolved_by = ${me.id}::uuid
    where id = ${id}::uuid and resolved_at is null
      and (${me.role === 'owner'}::boolean or target_id <> ${me.id}::uuid)
    returning to_json(media_ids) as files`);
  if (!closed) throw new Refusal(404, 'not_found');
  for (const file of closed.files) {
    const used = await query(sql`select 1 as ok from messages where media_id = ${file}::uuid limit 1`);
    if (used.length === 0) await removeMedia([file]);
  }
  await note(me, 'reportClosed');
  return json({ closed: true });
}

const AUDIENCES: Audience[] = ['all', 'guests', 'members', 'tenants'];

/** A public notice: to everyone or one kind of people from the administration, or to one room from its tenant or the owner. */
export async function announce(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const roomId = body.roomId == null ? null : (await assertRoom(me, body.roomId)).id;
  if (roomId ? !canAnnounceIn(me, roomId) : !can(me, 'broadcast')) throw new Refusal(422, roomId ? 'not_your_room' : 'staff_only');
  const text = cleanText(body.text, ANNOUNCEMENT_MAX);
  const audience = (roomId ? 'all' : (body.audience ?? 'all')) as Audience;
  if (!text || !AUDIENCES.includes(audience)) throw new Refusal(400, 'bad_request');
  if (me.role !== 'owner') await allowed(text);
  const sent = await query(sql`
    insert into announcements (author_id, room_id, audience, body) select ${me.id}::uuid, ${roomId}, ${audience}, ${text}
    where ${roomId === null || can(me, 'rooms')}::boolean or (select count(*) from announcements
      where author_id = ${me.id}::uuid and room_id is not null and created_at > now() - interval '1 day') < ${TENANT_NEWS_PER_DAY}
    returning id`);
  if (sent.length === 0) throw new Refusal(422, 'news_limit');
  await note(me, 'news', { roomId, note: text });
  return json({ sent: true }, 201);
}

export async function removeNews(me: PersonRow, id: string): Promise<Response> {
  const [item] = await query<{ room_id: string | null; body: string }>(sql`select room_id, body from announcements where id = ${id}::uuid and active`);
  if (!item) throw new Refusal(404, 'not_found');
  if (!canRemoveNews(me, { roomId: item.room_id })) throw new Refusal(422, 'staff_only');
  await query(sql`update announcements set active = false where id = ${id}::uuid`);
  await note(me, 'newsRemoved', { roomId: item.room_id, note: item.body });
  return json({ removed: true });
}

/** Public notices someone in `roomId` may read: the administration's to people like them, and that room's own. Whoever sends notices reads them all. */
const newsIn = (me: PersonRow, roomId: string | null) => sql`a.active and a.created_at > now() - make_interval(days => ${ANNOUNCEMENT_DAYS}::int)
  and (a.room_id is null or a.room_id = ${roomId})
  and (a.audience = 'all' or ${can(me, 'broadcast')}::boolean or a.audience = ${me.role === 'guest' ? 'guests' : 'members'}
    or (a.audience = 'tenants' and ${me.adminOf.length > 0}::boolean))`;

interface NewsRow {
  id: string;
  room_id: string | null;
  audience: Audience;
  body: string;
  author: string;
  created_at: string | Date;
}
const toNews = (row: NewsRow): Announcement => ({
  id: row.id,
  roomId: row.room_id,
  audience: row.audience,
  text: row.body,
  author: row.author,
  createdAt: iso(row.created_at),
});

export async function countNews(me: PersonRow, roomId: string | null): Promise<{ unread: number; latest: Announcement | null }> {
  const rows = await query<NewsRow & { unread: number }>(sql`
    select a.id, a.room_id, a.audience, a.body, p.name as author, a.created_at, count(*) over ()::int as unread
    from announcements a join people p on p.id = a.author_id
    where ${newsIn(me, roomId)} and a.author_id <> ${me.id}::uuid
      and a.created_at > (select news_seen_at from people where id = ${me.id}::uuid)
    order by a.created_at desc limit 1`);
  return { unread: rows[0]?.unread ?? 0, latest: rows[0] ? toNews(rows[0]) : null };
}

/** The list, marked as read from the moment it is opened. */
export async function readNews(me: PersonRow, room: string | null): Promise<Response> {
  const roomId = room ? (await assertRoom(me, room)).id : null;
  const rows = await query<NewsRow>(sql`
    select a.id, a.room_id, a.audience, a.body, p.name as author, a.created_at from announcements a join people p on p.id = a.author_id
    where ${newsIn(me, roomId)} order by a.created_at desc limit 50`);
  await query(sql`update people set news_seen_at = now() where id = ${me.id}::uuid`);
  return json({ news: rows.map(toNews) });
}
