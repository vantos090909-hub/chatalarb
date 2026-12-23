import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { ANNOUNCEMENT_MAX, canBroadcast, isStaff, REASON_MAX, REPORTED_MESSAGES } from '../../shared/rules.js';
import type { Announcement, Person, Report, ReportedMessage, ReportSource } from '../../shared/types.js';
import { between, iso } from './chat.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { removeMedia } from './media.js';
import { PERSON } from './private.js';
import { assertRoom } from './rooms.js';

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
  const roomId = source === 'room' ? assertRoom(me, body.roomId) : null;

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
  if (!isStaff(me.role)) throw new Refusal(422, 'staff_only');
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
  if (!isStaff(me.role)) throw new Refusal(422, 'staff_only');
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
  return json({ closed: true });
}

export async function announce(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  if (!canBroadcast(me.role)) throw new Refusal(422, 'staff_only');
  const text = cleanText(body.text, ANNOUNCEMENT_MAX);
  if (!text) throw new Refusal(400, 'bad_request');
  await query(sql`insert into announcements (author_id, body) values (${me.id}::uuid, ${text})`);
  return json({ sent: true }, 201);
}

export async function withdrawAnnouncement(me: PersonRow): Promise<Response> {
  if (!canBroadcast(me.role)) throw new Refusal(422, 'staff_only');
  // Only the one on screen: earlier ones have already left it and stay in the news.
  await query(sql`
    update announcements set active = false
    where id = (select id from announcements order by created_at desc limit 1)`);
  return json({ withdrawn: true });
}

/** What the administration announced lately, except what it took back. */
export async function readNews(): Promise<Response> {
  const rows = await query<{ id: string; body: string; author: string; created_at: string | Date }>(sql`
    select a.id, a.body, p.name as author, a.created_at from announcements a join people p on p.id = a.author_id
    where a.active and a.created_at > now() - interval '90 days' order by a.created_at desc limit 50`);
  return json({
    news: rows.map((row): Announcement => ({ id: row.id, text: row.body, author: row.author, createdAt: iso(row.created_at) })),
  });
}
