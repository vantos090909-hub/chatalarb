import { sql, type SQL } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { can } from '../../shared/permissions.js';
import { canDeleteFrom, canEnter, isStaff, TEXT_MAX, WARNING_DAYS } from '../../shared/rules.js';
import type {
  ActiveFriend,
  Ending,
  Me,
  Message,
  MessageKind,
  OpenThread,
  Person,
  SyncResponse,
  Thread,
} from '../../shared/types.js';
import { note } from './audit.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import { findPerson, readStars } from './economy.js';
import { ageOf, type PersonRow } from './identity.js';
import { assertMayPost, assertMayPostInRoom, fileResponse, finishedUpload, type MediaRow, removeFiles, removeMedia, REPORTED } from './media.js';
import { PRESENT, PERSON, privateAccess } from './private.js';
import { countNews } from './moderation.js';
import { denied, demandFeature } from './policy.js';
import { assertMayWrite, awaitsPassword, readRooms } from './rooms.js';
import { countNotices, noteMentions } from './notices.js';
import { readRoomLook, siteSetup } from './site.js';
import { screen } from './superbot.js';
import { isBanned } from './terms.js';
import { countVoice } from './voice.js';

const HISTORY = 60;
const MESSAGES_PER_10_SECONDS = 8;
// Re-reads a few seconds before the cursor: a message can commit after a slightly later one was already read.
const OVERLAP = sql.raw(`interval '5 seconds'`);

const PREVIEW: Record<Exclude<MessageKind, 'text'>, string> = {
  image: 'صورة',
  video: 'فيديو',
  audio: 'رسالة صوتية',
};
const PREVIEW_ONCE = { image: 'صورة لمرة واحدة', video: 'فيديو لمرة واحدة' };

interface MessageRow {
  id: string;
  room_id: string | null;
  recipient_id: string | null;
  kind: MessageKind;
  body: string;
  media_id: string | null;
  created_at: string | Date;
  deleted_at: string | Date | null;
  view_once: boolean;
  opened_at: string | Date | null;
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
  mediaId: row.view_once ? null : row.media_id,
  createdAt: iso(row.created_at),
  deleted: row.deleted_at !== null,
  viewOnce: row.view_once,
  opened: row.opened_at !== null,
});

/** What ends within the warning period, soonest first. The owner's rank never ends. */
function endingsOf(row: PersonRow): Ending[] {
  const all: { kind: Ending['kind']; roomId: string | null; end: string | Date | null }[] = [
    { kind: 'rank', roomId: null, end: row.role_expires_at },
    { kind: 'title', roomId: null, end: row.title && row.title_expires_at },
    ...row.rentals.map(({ roomId, endsAt }) => ({ kind: 'rent' as const, roomId, end: endsAt })),
  ];
  return all
    .flatMap(({ kind, roomId, end }) => (end ? [{ kind, roomId, endsAt: iso(end) }] : []))
    .filter(({ endsAt }) => {
      const left = Date.parse(endsAt) - Date.now();
      return left > 0 && left <= WARNING_DAYS * 86_400_000;
    })
    .sort((a, b) => a.endsAt.localeCompare(b.endsAt));
}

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
  endings: endingsOf(row),
  registered: row.registered,
  avatarId: row.avatar_media_id,
  frame: row.role === 'owner' ? 'lion' : row.frame,
  nameColor: row.name_color,
  textColor: row.text_color,
  no: row.account_no,
  age: ageOf(row.birth_year),
  relation: row.relation,
  can: row.can,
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

/** Messages before a moment, or the latest, oldest first. `reveal` includes the files that open one time, for the owner's review. */
export async function readPage(where: SQL, before: string | null, reveal = false): Promise<Message[]> {
  const rows = await query<MessageRow>(sql`
    select m.*, ${PERSON} from messages m join people p on p.id = m.sender_id
    where ${where} and m.deleted_at is null and (${before}::timestamptz is null or m.created_at < ${before}::timestamptz)
    order by m.created_at desc limit ${HISTORY}`);
  return rows.map((row) => (reveal ? { ...toMessage(row), mediaId: row.media_id } : toMessage(row))).reverse();
}

const notIgnored = (me: PersonRow, column: SQL) =>
  sql`not exists (select 1 from ignores i where i.owner_id = ${me.id}::uuid and i.target_id = ${column})`;

export const between = (a: string, b: string) =>
  sql`((m.sender_id = ${a}::uuid and m.recipient_id = ${b}::uuid) or (m.sender_id = ${b}::uuid and m.recipient_id = ${a}::uuid))`;

async function readRoom(me: PersonRow, id: string, since: string | null) {
  const [messages, people, pinned, look, [{ cleared_at: cleared }], voice] = await Promise.all([
    readMessages(sql`m.room_id = ${id} and ${notIgnored(me, sql`m.sender_id`)}`, since),
    query<{ person: Person }>(sql`
      select ${PERSON} from people p
      where p.room_id = ${id} and ${PRESENT} and ${notIgnored(me, sql`p.id`)}
      order by points desc, name limit 100`),
    query<MessageRow>(sql`
      select m.*, ${PERSON} from room_pins pin
      join messages m on m.id = pin.message_id join people p on p.id = m.sender_id
      where pin.room_id = ${id} and m.deleted_at is null and ${notIgnored(me, sql`m.sender_id`)}`),
    readRoomLook(id),
    query<{ cleared_at: string | Date | null }>(sql`select cleared_at from rooms where id = ${id}`),
    countVoice(me, id),
  ]);
  return { id, look, voice, messages, clearedAt: cleared && iso(cleared), people: people.map((row) => row.person), pinned: pinned[0] ? toMessage(pinned[0]) : null };
}

/** With `away` the conversation is open behind a hidden page, so nothing in it counts as read yet. Neither does a request to talk before it is accepted. */
async function readThread(me: PersonRow, peerId: string, since: string | null, away: boolean): Promise<OpenThread> {
  const mine = sql`owner_id = ${me.id}::uuid and peer_id = ${peerId}::uuid`;
  const [access, [sides]] = await Promise.all([
    privateAccess(me, peerId),
    query<{ cleared_at: string | Date | null; read_at: string | Date | null }>(sql`
      with opened as (update threads set unread = 0, read_at = case when state = 'open' then now() else read_at end where ${mine} and not ${away}::boolean)
      select (select cleared_at from threads where ${mine}) as cleared_at,
        (select read_at from threads where owner_id = ${peerId}::uuid and peer_id = ${me.id}::uuid) as read_at`),
  ]);
  const messages = await readMessages(between(me.id, peerId), since);
  return { ...access, messages, clearedAt: sides.cleared_at && iso(sides.cleared_at), readAt: sides.read_at && iso(sides.read_at) };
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
      and ${PRESENT}
    order by p.name limit 200`);
  return rows.map((row) => ({
    person: row.person,
    roomId: row.room_id,
    storyAt: row.story_at ? iso(row.story_at) : null,
  }));
}

/** Everything the open screen needs. The browser calls this every few seconds. */
export async function sync(me: PersonRow, params: URLSearchParams): Promise<Response> {
  const rooms = await readRooms();
  const roomId = params.get('room') ?? '';
  const requested = rooms.find(({ id }) => id === roomId);
  // A room deleted a moment ago answers like a closed one, and the browser moves on.
  const reachable = requested !== undefined && canEnter(me, requested);
  const passwordNeeded = reachable && (await awaitsPassword(me, requested));
  const permitted = reachable && !passwordNeeded;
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
      where room_id in (${roomId}, '*') and person_id = ${me.id}::uuid and until > now() and ${me.role !== 'owner'}::boolean
    ), place as (
      select case when ${permitted}::boolean and kicked is null then ${roomId}::text end as room from standing
    ), seen as (
      update people set last_seen_at = now(), room_id = place.room from place
      where id = ${me.id}::uuid
        and (last_seen_at < now() - interval '15 seconds' or room_id is distinct from place.room)
    )
    select now() as now, kicked, muted from standing`);
  const allowed = permitted && !kicked;

  // Opening a conversation clears its unread count, so it goes before the list is read.
  const thread = peerId ? await readThread(me, peerId, peerSince, params.has('away')) : null;
  const [room, threads, counts, [requests], notices, activeFriends, news, [reports], [contacts], stars, site] = await Promise.all([
    allowed ? readRoom(me, roomId, roomSince) : null,
    readThreads(me),
    query<{ room_id: string; count: number }>(sql`
      select p.room_id, count(*)::int as count from people p
      where ${PRESENT} and p.room_id is not null group by p.room_id`),
    query<{ count: number }>(sql`
      select count(*)::int as count from friendships where addressee_id = ${me.id}::uuid and not accepted`),
    countNotices(me),
    can(me, 'friends') ? readActiveFriends(me) : [],
    countNews(me, allowed ? roomId : null),
    can(me, 'reports')
      ? query<{ count: number }>(sql`
          select count(*)::int as count from reports where resolved_at is null
            and (${me.role === 'owner'}::boolean or target_id <> ${me.id}::uuid)`)
      : [{ count: 0 }],
    can(me, 'contacts')
      ? query<{ count: number }>(sql`select count(*)::int as count from contact_messages where closed_at is null`)
      : [{ count: 0 }],
    me.policy.features.stars ? readStars() : [],
    siteSetup(rooms, me.policy, params.get('site')),
  ]);

  const result: SyncResponse = {
    now: iso(now),
    site,
    me: toMe(me),
    room: room && { ...room, mutedUntil: muted && iso(muted) },
    kickedUntil: kicked && iso(kicked),
    passwordNeeded,
    stars,
    counts: Object.fromEntries(counts.map((row) => [row.room_id, row.count])),
    threads,
    thread,
    friendRequests: requests.count,
    ...notices,
    activeFriends,
    news,
    openReports: reports.count,
    openContacts: contacts.count,
  };
  return json(result);
}

/** Someone pressed the way out: they leave the lists now instead of lingering as away. */
export async function leave(me: PersonRow): Promise<Response> {
  await query(sql`
    with quiet as (delete from voice_seats where person_id = ${me.id}::uuid)
    update people set room_id = null, last_seen_at = least(last_seen_at, now() - interval '1 minute') where id = ${me.id}::uuid`);
  return json({ left: true });
}

/** The browser chooses the message id, so repeating a request after a dropped connection sends nothing twice. */
export async function send(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const id = uuid(body.id);
  const kind = body.kind as MessageKind;
  if (!['text', 'image', 'video', 'audio'].includes(kind)) throw new Refusal(400, 'bad_request');
  const written = kind === 'text' ? cleanText(body.text, TEXT_MAX) : '';
  if (kind === 'text' && !written) throw new Refusal(400, 'bad_request');

  // Neither the limits nor the word list nor Superbot apply to the owner.
  if (me.role !== 'owner') {
    const [[recent], banned] = await Promise.all([
      query<{ count: number }>(sql`
        select count(*)::int as count from messages
        where sender_id = ${me.id}::uuid and created_at > now() - interval '10 seconds'`),
      isBanned(written),
    ]);
    if (recent.count >= MESSAGES_PER_10_SECONDS) throw new Refusal(429, 'slow_down');
    if (banned) throw new Refusal(422, 'banned_text');
  }

  if (body.roomId !== undefined) {
    const roomId = await assertMayWrite(me, body.roomId);
    let file: string | null = null;
    if (kind !== 'text') {
      assertMayPostInRoom(me, kind);
      const upload = await finishedUpload(me, uuid(body.mediaId), 'room', { roomId });
      if (upload.kind !== kind) throw new Refusal(400, 'bad_request');
      file = upload.id;
    }
    await screen(me, written, roomId);
    const added = await query(sql`
      insert into messages (id, room_id, sender_id, kind, body, media_id)
      values (${id}::uuid, ${roomId}, ${me.id}::uuid, ${kind}, ${written}, ${file}::uuid)
      on conflict (id) do nothing returning id`);
    if (added.length > 0) await noteMentions(me, id, roomId, written);
    return json({ sent: true }, 201);
  }

  const to = uuid(body.to);
  await assertMayPost(me, to, kind);
  await screen(me, written, null);
  const viewOnce = body.viewOnce === true;
  if (viewOnce) {
    if (kind !== 'image' && kind !== 'video') throw new Refusal(400, 'bad_request');
    demandFeature(me, 'viewOnce');
    if (!can(me, 'viewOnce')) throw denied(me, 'feature_off');
  }
  let mediaId: string | null = null;
  if (kind !== 'text') {
    const file = await finishedUpload(me, uuid(body.mediaId), 'dm', { recipient: to });
    if (file.kind !== kind) throw new Refusal(400, 'bad_request');
    mediaId = file.id;
  }
  const preview = kind === 'text' ? written.slice(0, 80) : viewOnce ? PREVIEW_ONCE[kind as 'image' | 'video'] : PREVIEW[kind];
  await query(sql`
    with sent as (
      insert into messages (id, recipient_id, sender_id, kind, body, media_id, view_once)
      values (${id}::uuid, ${to}::uuid, ${me.id}::uuid, ${kind}, ${written}, ${mediaId}::uuid, ${viewOnce})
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

/**
 * Hands a view-once file to its receiver and deletes it. The message is marked first, in one step, so two quick
 * presses cannot both get the file.
 */
export async function openOnce(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const [file] = await query<MediaRow>(sql`
    with waiting as (
      select id, media_id from messages
      where id = ${uuid(body.id)}::uuid and recipient_id = ${me.id}::uuid and view_once and opened_at is null
        and deleted_at is null and media_id is not null for update
    ), opened as (
      update messages set opened_at = now(), changed_at = now(), media_id = null
      from waiting where messages.id = waiting.id returning waiting.media_id
    )
    select media.* from media join opened on opened.media_id = media.id`);
  if (!file) throw new Refusal(422, 'already_opened');
  return fileResponse(file, { 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline' }, () => removeMedia([file.id]));
}

/** Erases one message for everyone: your own anywhere, someone else's in a room where you may, and any for the owner. */
export async function deleteMessage(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const id = uuid(body.id);
  const [message] = await query<{ sender_id: string; room_id: string | null }>(sql`
    select sender_id, room_id from messages where id = ${id}::uuid and deleted_at is null`);
  if (!message) throw new Refusal(404, 'not_found');
  const { room_id: room } = message;
  const writer = message.sender_id === me.id ? null : await findPerson(message.sender_id);
  if (writer && !(room ? canDeleteFrom(me, writer, room) : can(me, 'watch'))) throw new Refusal(404, 'not_found');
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
  if (writer) await note(me, 'erased', { roomId: room, note: room ? writer.name : `${writer.name} · في الخاص` });
  return json({ deleted: true });
}

/** Deletes the whole conversation, files included, for both people. */
export async function clearThread(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  await clearBetween(me.id, uuid(body.person));
  return json({ cleared: true });
}

export async function clearBetween(a: string, b: string): Promise<void> {
  await query(sql`
    with gone as (delete from messages m where ${between(a, b)})
    update threads set cleared_at = now(), unread = 0, preview = ''
    where (owner_id = ${a}::uuid and peer_id = ${b}::uuid)
       or (owner_id = ${b}::uuid and peer_id = ${a}::uuid)`);
  const files = await query<{ id: string; chunks: number }>(sql`
    delete from media where purpose = 'dm'
      and ((owner_id = ${a}::uuid and recipient_id = ${b}::uuid)
        or (owner_id = ${b}::uuid and recipient_id = ${a}::uuid))
      and not exists (select 1 from messages where media_id = media.id)
      and not ${REPORTED}
    returning id, chunks`);
  await removeFiles(files);
}

/** Takes the conversation off my list until someone writes in it again. */
export async function closeThread(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  await query(sql`
    update threads set closed = true, unread = 0
    where owner_id = ${me.id}::uuid and peer_id = ${uuid(body.person)}::uuid`);
  return json({ closed: true });
}

/** Answers someone's first message: accepting opens the conversation and tells them, declining refuses them from then on. */
export async function answerRequest(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const accept = body.accept === true;
  const answered = await query(sql`
    with answered as (
      update threads set state = ${accept ? 'open' : 'declined'}, unread = case when ${accept}::boolean then unread else 0 end
      where owner_id = ${me.id}::uuid and peer_id = ${uuid(body.person)}::uuid and state = 'request' returning peer_id
    ), told as (
      insert into notices (person_id, kind, actor_id)
      select peer_id, 'talk', ${me.id}::uuid from answered where ${accept}::boolean
    )
    select 1 as ok from answered`);
  if (answered.length === 0) throw new Refusal(404, 'not_found');
  return json({ accepted: accept });
}
