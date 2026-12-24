import { sql, type SQL } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { findRoom } from '../../shared/rooms.js';
import { ANNOUNCEMENT_HOURS, canDeleteFrom, canEnter, canPostRoomMedia, isStaff, TEXT_MAX } from '../../shared/rules.js';
import type {
  ActiveFriend,
  Announcement,
  Me,
  Message,
  MessageKind,
  OpenThread,
  Person,
  SyncResponse,
  Thread,
} from '../../shared/types.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import { findPerson, readStars } from './economy.js';
import type { PersonRow } from './identity.js';
import { assertMayPost, finishedUpload, removeFiles, removeMedia, REPORTED } from './media.js';
import { ONLINE, PERSON, privateAccess } from './private.js';
import { assertMayWrite } from './rooms.js';
import { countNotices, noteMentions } from './notices.js';
import { readRoomLook } from './site.js';
import { isBanned } from './terms.js';

const HISTORY = 60;
const MESSAGES_PER_10_SECONDS = 8;
// Re-reads a few seconds before the cursor: a message can commit after a slightly later one was already read.
const OVERLAP = sql.raw(`interval '5 seconds'`);

const PREVIEW: Record<Exclude<MessageKind, 'text'>, string> = {
  image: 'صورة',
  video: 'فيديو',
  audio: 'رسالة صوتية',
};

interface MessageRow {
  id: string;
  room_id: string | null;
  recipient_id: string | null;
  kind: MessageKind;
  body: string;
  media_id: string | null;
  created_at: string | Date;
  deleted_at: string | Date | null;
  person: Person;
}

export const iso = (value: string | Date) => new Date(value).toISOString();

const toMessage = (row: MessageRow): Message => ({
  id: row.id,
  roomId: row.room_id,
  recipientId: row.recipient_id,
  sender: row.person,
  kind: row.kind,
  body: row.body,
  mediaId: row.media_id,
  createdAt: iso(row.created_at),
  deleted: row.deleted_at !== null,
});

export const toMe = (row: PersonRow): Me => ({
  id: row.id,
  name: row.name,
  role: row.role,
  title: row.title,
  awards: row.awards,
  points: row.points,
  dmClosed: row.dm_closed,
  blockMedia: row.block_media,
  hideFriends: row.hide_friends,
  soundOn: row.sound_on,
  country: row.country,
  gender: row.gender,
  adminOf: row.adminOf,
  roleEndsAt: row.role_expires_at && iso(row.role_expires_at),
  avatarId: row.avatar_media_id,
  nameColor: row.name_color,
  textColor: row.text_color,
});

/** A cursor sent back by the browser, or null for a fresh load. */
function cursor(value: string | null): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  if (Number.isNaN(time)) throw new Refusal(400, 'bad_request');
  return new Date(time).toISOString();
}

async function readMessages(where: SQL, since: string | null): Promise<Message[]> {
  const rows = await query<MessageRow>(
    since
      ? sql`select m.*, ${PERSON} from messages m join people p on p.id = m.sender_id
            where ${where} and m.changed_at > ${since}::timestamptz - ${OVERLAP}
            order by m.changed_at desc limit 200`
      : sql`select m.*, ${PERSON} from messages m join people p on p.id = m.sender_id
            where ${where} and m.deleted_at is null
            order by m.created_at desc limit ${HISTORY}`
  );
  return rows.map(toMessage).reverse();
}

const notIgnored = (me: PersonRow, column: SQL) =>
  sql`not exists (select 1 from ignores i where i.owner_id = ${me.id}::uuid and i.target_id = ${column})`;

export const between = (a: string, b: string) =>
  sql`((m.sender_id = ${a}::uuid and m.recipient_id = ${b}::uuid) or (m.sender_id = ${b}::uuid and m.recipient_id = ${a}::uuid))`;

async function readRoom(me: PersonRow, id: string, since: string | null) {
  const [messages, people, pinned, look] = await Promise.all([
    readMessages(sql`m.room_id = ${id} and ${notIgnored(me, sql`m.sender_id`)}`, since),
    query<{ person: Person }>(sql`
      select ${PERSON} from people p
      where room_id = ${id} and last_seen_at > now() - ${ONLINE} and ${notIgnored(me, sql`p.id`)}
      order by points desc, name limit 100`),
    query<MessageRow>(sql`
      select m.*, ${PERSON} from room_pins pin
      join messages m on m.id = pin.message_id join people p on p.id = m.sender_id
      where pin.room_id = ${id} and m.deleted_at is null and ${notIgnored(me, sql`m.sender_id`)}`),
    readRoomLook(id),
  ]);
  return { id, look, messages, people: people.map((row) => row.person), pinned: pinned[0] ? toMessage(pinned[0]) : null };
}

async function readThread(me: PersonRow, peerId: string, since: string | null): Promise<OpenThread> {
  const [access, [mine]] = await Promise.all([
    privateAccess(me, peerId),
    query<{ cleared_at: string | Date | null }>(sql`
      update threads set unread = 0 where owner_id = ${me.id}::uuid and peer_id = ${peerId}::uuid returning cleared_at`),
  ]);
  const messages = await readMessages(between(me.id, peerId), since);
  return { ...access, messages, clearedAt: mine?.cleared_at ? iso(mine.cleared_at) : null };
}

async function readThreads(me: PersonRow): Promise<Thread[]> {
  const rows = await query<{ person: Person; unread: number; preview: string; request: boolean; last_at: string | Date }>(sql`
    select ${PERSON}, t.unread, t.preview, t.state = 'request' as request, t.last_at
    from threads t join people p on p.id = t.peer_id
    where t.owner_id = ${me.id}::uuid and not t.closed and t.state <> 'declined' and ${notIgnored(me, sql`p.id`)}
    order by t.last_at desc limit 50`);
  return rows.map(({ last_at, ...thread }) => ({ ...thread, lastAt: iso(last_at) }));
}

/** Friends in the chat now, with what they are doing. The browser compares these to announce changes. */
async function readActiveFriends(me: PersonRow): Promise<ActiveFriend[]> {
  const rows = await query<{ person: Person; room_id: string | null; story_at: string | Date | null }>(sql`
    select ${PERSON}, p.room_id, p.story_at from friendships f
    join people p on p.id = case when f.requester_id = ${me.id}::uuid then f.addressee_id else f.requester_id end
    where f.accepted and ${me.id}::uuid in (f.requester_id, f.addressee_id)
      and p.last_seen_at > now() - ${ONLINE}
    order by p.name limit 200`);
  return rows.map((row) => ({
    person: row.person,
    roomId: row.room_id,
    storyAt: row.story_at ? iso(row.story_at) : null,
  }));
}

/** The latest message from the administration, for a day or until it is withdrawn. */
async function readAnnouncement(): Promise<Announcement | null> {
  const [row] = await query<{ id: string; body: string; active: boolean; author: string; created_at: string | Date }>(sql`
    select a.id, a.body, a.active, p.name as author, a.created_at
    from announcements a join people p on p.id = a.author_id
    where a.created_at > now() - make_interval(hours => ${ANNOUNCEMENT_HOURS}::int)
    order by a.created_at desc limit 1`);
  return row?.active ? { id: row.id, text: row.body, author: row.author, createdAt: iso(row.created_at) } : null;
}

/** Everything the open screen needs. The browser calls this every few seconds. */
export async function sync(me: PersonRow, params: URLSearchParams): Promise<Response> {
  const requested = findRoom(params.get('room'));
  if (!requested) throw new Refusal(400, 'bad_request');
  const permitted = canEnter(me, requested);
  const peer = params.get('peer');
  const peerId = peer ? uuid(peer) : null;
  const roomSince = cursor(params.get('since'));
  const peerSince = cursor(params.get('peerSince'));

  const [{ now, kicked, muted }] = await query<{
    now: string | Date;
    kicked: string | Date | null;
    muted: string | Date | null;
  }>(sql`
    with standing as (
      select max(until) filter (where kind = 'kick') as kicked, max(until) filter (where kind = 'mute') as muted
      from room_sanctions
      where room_id = ${requested.id} and person_id = ${me.id}::uuid and until > now() and ${me.role !== 'owner'}::boolean
    ), place as (
      select case when ${permitted}::boolean and kicked is null then ${requested.id}::text end as room from standing
    ), seen as (
      update people set last_seen_at = now(), room_id = place.room from place
      where id = ${me.id}::uuid
        and (last_seen_at < now() - interval '15 seconds' or room_id is distinct from place.room)
    )
    select now() as now, kicked, muted from standing`);
  const allowed = permitted && !kicked;

  // Opening a conversation clears its unread count, so it goes before the list is read.
  const thread = peerId ? await readThread(me, peerId, peerSince) : null;
  const [room, threads, counts, [requests], notices, activeFriends, announcement, [reports], [contacts], stars] = await Promise.all([
    allowed ? readRoom(me, requested.id, roomSince) : null,
    readThreads(me),
    query<{ room_id: string; count: number }>(sql`
      select room_id, count(*)::int as count from people
      where last_seen_at > now() - ${ONLINE} and room_id is not null group by room_id`),
    query<{ count: number }>(sql`
      select count(*)::int as count from friendships where addressee_id = ${me.id}::uuid and not accepted`),
    countNotices(me),
    me.role === 'guest' ? [] : readActiveFriends(me),
    readAnnouncement(),
    isStaff(me.role)
      ? query<{ count: number }>(sql`
          select count(*)::int as count from reports where resolved_at is null
            and (${me.role === 'owner'}::boolean or target_id <> ${me.id}::uuid)`)
      : [{ count: 0 }],
    me.role === 'owner'
      ? query<{ count: number }>(sql`select count(*)::int as count from contact_messages where closed_at is null`)
      : [{ count: 0 }],
    readStars(),
  ]);

  const result: SyncResponse = {
    now: iso(now),
    me: toMe(me),
    room: room && { ...room, mutedUntil: muted && iso(muted) },
    kickedUntil: kicked && iso(kicked),
    stars,
    counts: Object.fromEntries(counts.map((row) => [row.room_id, row.count])),
    threads,
    thread,
    friendRequests: requests.count,
    notices,
    activeFriends,
    announcement,
    openReports: reports.count,
    openContacts: contacts.count,
  };
  return json(result);
}

/** The browser chooses the message id, so repeating a request after a dropped connection sends nothing twice. */
export async function send(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const id = uuid(body.id);
  const kind = body.kind as MessageKind;
  if (!['text', 'image', 'video', 'audio'].includes(kind)) throw new Refusal(400, 'bad_request');
  const written = kind === 'text' ? cleanText(body.text, TEXT_MAX) : '';
  if (kind === 'text' && !written) throw new Refusal(400, 'bad_request');

  const [[recent], banned] = await Promise.all([
    query<{ count: number }>(sql`
      select count(*)::int as count from messages
      where sender_id = ${me.id}::uuid and created_at > now() - interval '10 seconds'`),
    isBanned(written),
  ]);
  if (recent.count >= MESSAGES_PER_10_SECONDS) throw new Refusal(429, 'slow_down');
  if (banned) throw new Refusal(422, 'banned_text');

  if (body.roomId !== undefined) {
    const roomId = await assertMayWrite(me, body.roomId);
    let file: string | null = null;
    if (kind !== 'text') {
      if (!canPostRoomMedia(me)) throw new Refusal(422, 'room_media_level');
      const upload = await finishedUpload(me, uuid(body.mediaId), 'room', { roomId });
      if (upload.kind !== kind) throw new Refusal(400, 'bad_request');
      file = upload.id;
    }
    const added = await query(sql`
      insert into messages (id, room_id, sender_id, kind, body, media_id)
      values (${id}::uuid, ${roomId}, ${me.id}::uuid, ${kind}, ${written}, ${file}::uuid)
      on conflict (id) do nothing returning id`);
    if (added.length > 0) await noteMentions(me, id, roomId, written);
    return json({ sent: true }, 201);
  }

  const to = uuid(body.to);
  await assertMayPost(me, to, kind);
  let mediaId: string | null = null;
  if (kind !== 'text') {
    const file = await finishedUpload(me, uuid(body.mediaId), 'dm', { recipient: to });
    if (file.kind !== kind) throw new Refusal(400, 'bad_request');
    mediaId = file.id;
  }
  const preview = kind === 'text' ? written.slice(0, 80) : PREVIEW[kind];
  await query(sql`
    with sent as (
      insert into messages (id, recipient_id, sender_id, kind, body, media_id)
      values (${id}::uuid, ${to}::uuid, ${me.id}::uuid, ${kind}, ${written}, ${mediaId}::uuid)
      on conflict (id) do nothing returning created_at
    ), mine as (
      insert into threads (owner_id, peer_id, preview, last_at)
      select ${me.id}::uuid, ${to}::uuid, ${preview}, created_at from sent
      on conflict (owner_id, peer_id) do update
        set preview = excluded.preview, last_at = excluded.last_at, closed = false, state = 'open'
    )
    insert into threads (owner_id, peer_id, preview, last_at, unread, state)
    select ${to}::uuid, ${me.id}::uuid, ${preview}, created_at, 1,
      case when ${isStaff(me.role)}::boolean or exists (
        select 1 from friendships where accepted and least(requester_id, addressee_id) = least(${me.id}::uuid, ${to}::uuid)
          and greatest(requester_id, addressee_id) = greatest(${me.id}::uuid, ${to}::uuid)
      ) then 'open' else 'request' end
    from sent
    on conflict (owner_id, peer_id) do update
      set preview = excluded.preview, last_at = excluded.last_at, closed = false, unread = threads.unread + 1`);
  return json({ sent: true }, 201);
}

/** Erases one message for everyone: your own anywhere, or someone else's in a room where you may. */
export async function deleteMessage(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const id = uuid(body.id);
  const [message] = await query<{ sender_id: string; room_id: string | null }>(sql`
    select sender_id, room_id from messages where id = ${id}::uuid and deleted_at is null`);
  if (!message) throw new Refusal(404, 'not_found');
  if (message.sender_id !== me.id) {
    const { room_id: room } = message;
    if (!room || !canDeleteFrom(me, await findPerson(message.sender_id), room)) throw new Refusal(404, 'not_found');
  }
  const [gone] = await query<{ media_id: string | null }>(sql`
    with old as (
      select m.id, m.media_id, m.sender_id, m.recipient_id, m.created_at
      from messages m where m.id = ${id}::uuid and m.deleted_at is null
    ), erased as (
      update messages set body = '', media_id = null, deleted_at = now(), changed_at = now()
      where id in (select id from old)
    ), quoted as (
      delete from notices where message_id in (select id from old)
    ), previews as (
      update threads t set preview = 'حُذفت رسالة' from old
      where t.last_at = old.created_at
        and ((t.owner_id = old.sender_id and t.peer_id = old.recipient_id)
          or (t.owner_id = old.recipient_id and t.peer_id = old.sender_id))
    )
    select media_id from old`);
  if (!gone) throw new Refusal(404, 'not_found');
  await removeMedia([gone.media_id]);
  return json({ deleted: true });
}

/** Deletes the whole conversation, files included, for both people. */
export async function clearThread(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const peer = uuid(body.person);
  await query(sql`
    with gone as (delete from messages m where ${between(me.id, peer)})
    update threads set cleared_at = now(), unread = 0, preview = ''
    where (owner_id = ${me.id}::uuid and peer_id = ${peer}::uuid)
       or (owner_id = ${peer}::uuid and peer_id = ${me.id}::uuid)`);
  const files = await query<{ id: string; chunks: number }>(sql`
    delete from media where purpose = 'dm'
      and ((owner_id = ${me.id}::uuid and recipient_id = ${peer}::uuid)
        or (owner_id = ${peer}::uuid and recipient_id = ${me.id}::uuid))
      and not exists (select 1 from messages where media_id = media.id)
      and not ${REPORTED}
    returning id, chunks`);
  await removeFiles(files);
  return json({ cleared: true });
}

/** Takes the conversation off my list until someone writes in it again. */
export async function closeThread(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  await query(sql`
    update threads set closed = true, unread = 0
    where owner_id = ${me.id}::uuid and peer_id = ${uuid(body.person)}::uuid`);
  return json({ closed: true });
}

/** Answers someone's first message: accepting opens the conversation, declining refuses them from then on. */
export async function answerRequest(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const accept = body.accept === true;
  const answered = await query(sql`
    update threads set state = ${accept ? 'open' : 'declined'}, unread = case when ${accept}::boolean then unread else 0 end
    where owner_id = ${me.id}::uuid and peer_id = ${uuid(body.person)}::uuid and state = 'request' returning 1 as ok`);
  if (answered.length === 0) throw new Refusal(404, 'not_found');
  return json({ accepted: accept });
}
