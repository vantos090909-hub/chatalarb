import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { foldArabic } from '../../shared/rooms.js';
import type { MediaItem, Message, Person, PrivateChat } from '../../shared/types.js';
import { note } from './audit.js';
import { between, clearBetween, iso, readPage } from './chat.js';
import { findPerson } from './economy.js';
import { json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { demand } from './policy.js';
import { PERSON } from './private.js';

/** Private conversations between other people, newest first. Members are told in the chat that this is possible. */
export async function readPrivateChats(me: PersonRow, search: string): Promise<Response> {
  demand(me, 'watch');
  const like = `%${foldArabic(search).slice(0, 30).replace(/[\\%_]/g, '\\$&')}%`;
  const rows = await query<{ a: Person; b: Person; preview: string; last_at: string | Date }>(sql`
    select t.preview, t.last_at,
      (select person from (select ${PERSON} from people p where p.id = t.owner_id) one) as a,
      (select person from (select ${PERSON} from people p where p.id = t.peer_id) two) as b
    from threads t join people x on x.id = t.owner_id join people y on y.id = t.peer_id
    where t.owner_id < t.peer_id and ${me.id}::uuid not in (t.owner_id, t.peer_id) and t.preview <> ''
      and (x.name_key like ${like} or y.name_key like ${like})
    order by t.last_at desc limit 60`);
  return json({ chats: rows.map(({ last_at, ...row }): PrivateChat => ({ ...row, lastAt: iso(last_at) })) });
}

/** One conversation. Opening it is written into the record. */
export async function readPrivateChat(me: PersonRow, params: URLSearchParams): Promise<Response> {
  demand(me, 'watch');
  const before = params.get('before');
  if (before && Number.isNaN(Date.parse(before))) throw new Refusal(400, 'bad_request');
  const [a, b] = await Promise.all([findPerson(uuid(params.get('a'))), findPerson(uuid(params.get('b')))]);
  if (!before) {
    await note(me, 'watch', { note: `${a.name} ↔ ${b.name}` });
  }
  const messages: Message[] = await readPage(between(a.id, b.id), before, true);
  return json({ messages });
}

/** Deletes a conversation between two other people for both of them, files included. */
export async function clearPrivateChat(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'watch');
  const [a, b] = await Promise.all([findPerson(uuid(body.a)), findPerson(uuid(body.b))]);
  await clearBetween(a.id, b.id);
  await note(me, 'chatCleared', { note: `${a.name} ↔ ${b.name}` });
  return json({ cleared: true });
}

const MEDIA_PAGE = 30;

/** Files sent in rooms or in private, newest first, so the owner can look at them and delete them. */
export async function readMedia(me: PersonRow, params: URLSearchParams): Promise<Response> {
  demand(me, 'watch');
  const inPrivate = params.get('place') === 'private';
  const before = params.get('before');
  if (before && Number.isNaN(Date.parse(before))) throw new Refusal(400, 'bad_request');
  if (inPrivate && !before) await note(me, 'watch', { note: 'الوسائط الخاصة' });
  const rows = await query<Omit<MediaItem, 'createdAt'> & { created_at: string | Date }>(sql`
    select m.media_id as id, m.id as "messageId", m.kind, m.room_id as "roomId", m.view_once as "viewOnce", m.created_at,
      (select person from (select ${PERSON} from people p where p.id = m.sender_id) one) as sender,
      (select person from (select ${PERSON} from people p where p.id = m.recipient_id) two) as recipient
    from messages m
    where m.media_id is not null and m.deleted_at is null and (m.recipient_id is not null) = ${inPrivate}::boolean
      and (${before}::timestamptz is null or m.created_at < ${before}::timestamptz)
    order by m.created_at desc limit ${MEDIA_PAGE}`);
  return json({
    media: rows.map(({ created_at, ...row }): MediaItem => ({ ...row, createdAt: iso(created_at) })),
    more: rows.length === MEDIA_PAGE,
  });
}
