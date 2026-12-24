import { useSyncExternalStore } from 'react';
import { DEFAULT_ROOM_ID, roomLabel, type Room } from '../../shared/rooms';
import { isOwner, ROLE_LABELS, TITLES } from '../../shared/rules';
import { DEFAULT_TONES, type ToneEvent, type Tones } from '../../shared/tones';
import type {
  ActiveFriend,
  Announcement,
  Look,
  Me,
  Message,
  MessageKind,
  OpenThread,
  Person,
  Settings,
  Star,
  SyncResponse,
  Thread,
} from '../../shared/types';
import { ApiError, errorText, get, post } from './api';
import { upload } from './media';
import { noticeText } from './notices';
import { setDisplay } from './display';
import { findRoom, setRooms } from './rooms';
import { setApp } from './site';
import { ring } from './sound';

const ROOM_KEY = 'chat-room';
const KEEP = 300;
/** After a longer gap the screen reloads the latest messages instead of catching up one by one. */
const STALE_MS = 60_000;

/** The same friend is announced at most once in this time, so a weak connection does not repeat it. */
const FRIEND_QUIET_MS = 5 * 60_000;
const TOASTS = 3;

/** News shown briefly at the top of the screen. */
export interface Toast {
  id: number;
  kind: 'friend' | 'story' | 'request' | 'message' | 'talk' | 'mention' | 'comment' | 'notice';
  text: string;
  /** The sound it makes. */
  event: ToneEvent;
  person?: Person;
  /** Where a mention was made. */
  roomId?: string | null;
}

/** The owner or a VIP who just came into the room. */
export interface Entrance {
  id: number;
  person: Person;
}
const ENTRANCES = 2;
/** When several things arrive at once, the first of these is heard. */
const LOUDEST: ToneEvent[] = ['mention', 'news', 'message', 'friend', 'notice'];

/** What the previous answer contained; news is whatever the next one adds. */
interface Seen {
  friends: Set<string>;
  requests: number;
  unread: Map<string, number>;
  newsId: string | null;
  noticeId: string | null;
  friendNoticeId: string | null;
}

/** Text the server refused, on its way back to the writing box it came from. */
export interface Returned {
  key: number;
  peerId: string | null;
  text: string;
  error: string;
}

/** What the automatic system says in the conversation where it stopped something. There is one at a time, so it never repeats. */
export interface SystemNote {
  peerId: string | null;
  roomId: string | null;
  text: string;
}
/** Refusals that come from the rules of the chat rather than from a fault. */
const RULES = new Set([
  'guest_denied', 'guest_receive', 'feature_off', 'write_off', 'private_off', 'media_off', 'links_off', 'room_locked', 'room_media_level',
  'bot_link', 'bot_repeat', 'bot_muted', 'media_disabled',
]);

export interface Outgoing {
  message: Message;
  file?: Blob;
  localUrl?: string;
  error: string | null;
}

export interface ChatState {
  phase: 'loading' | 'ready' | 'failed' | 'banned';
  /** When a ban ends; null is never. */
  bannedUntil: string | null;
  rooms: Room[];
  tones: Tones;
  connected: boolean;
  me: Me | null;
  roomId: string;
  /** False until the open room's first messages arrive. */
  roomReady: boolean;
  messages: Message[];
  people: Person[];
  counts: Record<string, number>;
  threads: Thread[];
  peerId: string | null;
  thread: OpenThread | null;
  friendRequests: number;
  notices: number;
  /** Accepted friendships and talks, and friends' stories, not seen yet. */
  friendNotices: number;
  activeFriends: ActiveFriend[];
  /** Public notices not read yet. */
  news: number;
  /** The newest unread one: shown as a strip, and it tells an open list to load again. */
  latestNews: Announcement | null;
  openReports: number;
  openContacts: number;
  toasts: Toast[];
  stars: Star[];
  pinned: Message | null;
  mutedUntil: string | null;
  /** Set while this person is kept out of the open room. */
  kickedUntil: string | null;
  entrances: Entrance[];
  look: Look | null;
  voice: { people: number; speakers: number };
  /** The open room asks for its password. */
  passwordNeeded: boolean;
  outgoing: Outgoing[];
  returned: Returned | null;
  notice: string | null;
  system: SystemNote | null;
}

const byTime = (a: Message, b: Message) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

function merge(current: Message[], incoming: Message[]): Message[] {
  if (incoming.length === 0) return current;
  const all = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    if (message.deleted) all.delete(message.id);
    else all.set(message.id, message);
  }
  return [...all.values()].sort(byTime).slice(-KEEP);
}

/** What a room shows before it loads, or while it is closed to this person. */
const EMPTY_ROOM = { messages: [], people: [], pinned: null, mutedUntil: null, kickedUntil: null, entrances: [], look: null, voice: { people: 0, speakers: 0 }, passwordNeeded: false };

const LOOK = ['name', 'role', 'title', 'points', 'country', 'gender', 'avatarId', 'frame', 'nameColor', 'textColor'] as const;
const LISTS = ['adminOf', 'awards'] as const;

/** Gives messages already on screen the sender's current name, level, picture and colours. */
function refreshSenders(messages: Message[], people: Person[]): Message[] {
  const current = new Map(people.map((person) => [person.id, person]));
  let changed = false;
  const next = messages.map((message) => {
    const sender = current.get(message.sender.id);
    if (!sender) return message;
    const same = LOOK.every((key) => sender[key] === message.sender[key]);
    if (same && LISTS.every((key) => sender[key].join() === message.sender[key].join())) return message;
    changed = true;
    return { ...message, sender };
  });
  return changed ? next : messages;
}

/** Keeps one visitor's chat screen in step with the server by asking for changes every few seconds. */
export class ChatEngine {
  private state: ChatState = {
    phase: 'loading',
    bannedUntil: null,
    rooms: [],
    tones: DEFAULT_TONES,
    connected: true,
    me: null,
    roomId: sessionStorage.getItem(ROOM_KEY) ?? DEFAULT_ROOM_ID,
    roomReady: false,
    messages: [],
    people: [],
    counts: {},
    threads: [],
    peerId: null,
    thread: null,
    friendRequests: 0,
    notices: 0,
    friendNotices: 0,
    activeFriends: [],
    news: 0,
    latestNews: null,
    openReports: 0,
    openContacts: 0,
    toasts: [],
    stars: [],
    pinned: null,
    mutedUntil: null,
    kickedUntil: null,
    entrances: [],
    look: null,
    voice: { people: 0, speakers: 0 },
    passwordNeeded: false,
    outgoing: [],
    returned: null,
    notice: null,
    system: null,
  };
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private busy = false;
  private askAgain = false;
  private siteVersion = '';
  private roomCursor: string | null = null;
  private peerCursor: string | null = null;
  /** Rises whenever a conversation starts over, so an answer already on its way is not mixed into it. */
  private epoch = 0;
  private lastSyncAt = 0;
  private lastActivityAt = Date.now();
  private seen: Seen | null = null;
  private announcedAt = new Map<string, number>();
  private toastId = 0;
  private present: { roomId: string; ids: Set<string> } | null = null;

  constructor(private readonly onSessionLost: (code: string) => void) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.state;

  private set(patch: Partial<ChatState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  start = () => {
    this.running = true;
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    void this.sync();
    return () => {
      this.running = false;
      clearTimeout(this.timer);
      document.removeEventListener('visibilitychange', this.wake);
      window.removeEventListener('online', this.wake);
    };
  };

  /** Stops asking and takes this person off the lists at once. Nothing here may keep someone from leaving, so it never fails. */
  leave = async () => {
    this.running = false;
    clearTimeout(this.timer);
    // An answer still on its way would put them back in the room.
    for (let waited = 0; this.busy && waited < 2000; waited += 50) await new Promise((done) => setTimeout(done, 50));
    await Promise.race([post('leave', {}).catch(() => undefined), new Promise((done) => setTimeout(done, 2000))]);
  };

  private wake = () => {
    if (!document.hidden) this.poke();
  };

  /** Checks for news now and returns to the fast pace. */
  poke = () => {
    this.lastActivityAt = Date.now();
    void this.sync();
  };

  private nextDelay(): number | null {
    const quiet = Date.now() - this.lastActivityAt;
    if (document.hidden) return quiet < 10 * 60_000 ? 30_000 : null;
    if (quiet < 60_000) return 2500;
    if (quiet < 5 * 60_000) return 5000;
    return 8000;
  }

  private async sync(): Promise<void> {
    if (this.busy) {
      this.askAgain = true;
      return;
    }
    clearTimeout(this.timer);
    this.busy = true;
    if (Date.now() - this.lastSyncAt > STALE_MS) this.roomCursor = this.peerCursor = null;

    const { roomId, peerId } = this.state;
    const roomSince = this.roomCursor;
    const peerSince = this.peerCursor;
    const epoch = this.epoch;
    const params = new URLSearchParams({ room: roomId, site: this.siteVersion });
    if (roomSince) params.set('since', roomSince);
    if (peerId) params.set('peer', peerId);
    if (peerId && peerSince) params.set('peerSince', peerSince);
    // An open conversation behind another app or a dark screen has not been read.
    if (document.hidden) params.set('away', '1');

    try {
      const data = await get<SyncResponse>(`sync?${params}`);
      if (this.running) this.apply(data, { roomId, peerId, roomSince, peerSince, epoch });
    } catch (error) {
      if (this.running) this.fail(error);
    } finally {
      this.busy = false;
      if (this.running) {
        if (this.askAgain) {
          this.askAgain = false;
          void this.sync();
        } else {
          const delay = this.nextDelay();
          if (delay !== null) this.timer = setTimeout(() => void this.sync(), delay);
        }
      }
    }
  }

  private apply(
    data: SyncResponse,
    asked: { roomId: string; peerId: string | null; roomSince: string | null; peerSince: string | null; epoch: number }
  ) {
    const recent = Date.now() - this.lastSyncAt < STALE_MS;
    this.lastSyncAt = Date.now();
    const patch: Partial<ChatState> = {};
    if (data.site) {
      this.siteVersion = data.site.version;
      setRooms(data.site.rooms);
      patch.rooms = data.site.rooms;
      patch.tones = data.site.tones;
      setDisplay(data.site.display);
      setApp(data.site.app);
    }
    Object.assign(patch, {
      stars: data.stars,
      phase: 'ready',
      connected: true,
      me: data.me,
      counts: data.counts,
      threads: data.threads,
      friendRequests: data.friendRequests,
      notices: data.notices.unread,
      activeFriends: data.activeFriends,
      friendNotices: data.friendNotices.unread,
      news: data.news.unread,
      latestNews: data.news.latest,
      openReports: data.openReports,
      openContacts: data.openContacts,
      toasts: this.news(data),
    } satisfies Partial<ChatState>);
    const standing = this.standingNotice(data.me);
    if (standing) patch.notice = standing;
    const arrived = new Set<string>();

    const current = asked.epoch === this.epoch;
    if (current && asked.roomId === this.state.roomId) {
      if (data.room) {
        const known = this.state.messages.length;
        const { clearedAt } = data.room;
        const held = asked.roomSince ? this.state.messages.filter((m) => !clearedAt || m.createdAt > clearedAt) : [];
        patch.messages = refreshSenders(
          merge(held, data.room.messages),
          data.room.people
        );
        patch.people = data.room.people;
        patch.roomReady = true;
        patch.pinned = data.room.pinned;
        patch.look = data.room.look;
        patch.mutedUntil = data.room.mutedUntil;
        patch.kickedUntil = null;
        patch.passwordNeeded = false;
        patch.voice = data.room.voice;
        patch.entrances = this.entrances(asked.roomId, data.room.people, data.me.id, recent);
        this.roomCursor = data.now;
        data.room.messages.forEach((message) => arrived.add(message.id));
        if (patch.messages.length > known) this.lastActivityAt = Date.now();
      } else if (data.kickedUntil) {
        Object.assign(patch, { ...EMPTY_ROOM, roomReady: true, kickedUntil: data.kickedUntil });
        this.roomCursor = null;
      } else if (data.passwordNeeded) {
        Object.assign(patch, { ...EMPTY_ROOM, roomReady: true, passwordNeeded: true });
        this.roomCursor = null;
      } else {
        // The room closed to this visitor: the owner deleted it, or they lost the VIP rank.
        patch.notice = errorText(new ApiError(findRoom(asked.roomId) ? 'vip_only' : 'room_gone'));
        queueMicrotask(() => this.openRoom(DEFAULT_ROOM_ID));
      }
    }
    if (current && asked.peerId === this.state.peerId && data.thread) {
      const { clearedAt } = data.thread;
      const messages = merge(asked.peerSince ? (this.state.thread?.messages ?? []) : [], data.thread.messages);
      const kept = messages.filter((m) => !clearedAt || m.createdAt > clearedAt);
      if (document.hidden && data.me.soundOn && this.state.thread) {
        const known = new Set(this.state.thread.messages.map((message) => message.id));
        if (data.thread.messages.some((m) => !m.deleted && m.sender.id !== data.me.id && !known.has(m.id))) ring(this.state.tones.message);
      }
      patch.thread = { ...data.thread, messages: refreshSenders(kept, [data.thread.person, data.me]) };
      this.peerCursor = data.now;
      data.thread.messages.forEach((message) => arrived.add(message.id));
    }
    if (data.threads.some((thread) => thread.unread > 0)) this.lastActivityAt = Date.now();

    if (this.state.outgoing.some((item) => arrived.has(item.message.id))) {
      patch.outgoing = this.state.outgoing.filter((item) => {
        if (!arrived.has(item.message.id)) return true;
        if (item.localUrl) URL.revokeObjectURL(item.localUrl);
        return false;
      });
    }
    this.set(patch);
  }

  /** Tells people when their own rank or room changes. */
  private standingNotice(next: Me): string | null {
    const last = this.state.me;
    if (!last) return null;
    const gained = findRoom(next.adminOf.find((id) => !last.adminOf.includes(id)));
    if (gained) return `أصبحت مستأجر ${roomLabel(gained)}`;
    const lost = findRoom(last.adminOf.find((id) => !next.adminOf.includes(id)));
    if (lost) return `انتهى تأجيرك لـ${roomLabel(lost)}`;
    if (next.title !== last.title) {
      return next.title ? `مُنحت لقب ${TITLES[next.title].label}` : `انتهى لقب ${TITLES[last.title!].label}`;
    }
    if (last.role === next.role) return null;
    if (last.role === 'guest') return `رتبتك الآن: ${ROLE_LABELS[next.role]}`;
    return next.role === 'member' ? `انتهت رتبة ${ROLE_LABELS[last.role]}، وأنت الآن عضو` : `رتبتك الآن: ${ROLE_LABELS[next.role]}`;
  }

  /** Notes who is in the room and announces the owner, VIPs, royal titles and frame holders that were not there a moment ago. */
  private entrances(roomId: string, people: Person[], myId: string, recent: boolean): Entrance[] {
    const before = this.present;
    this.present = { roomId, ids: new Set(people.map((person) => person.id)) };
    if (!recent || before?.roomId !== roomId) return this.state.entrances;
    const added: Entrance[] = [];
    for (const person of people) {
      if (person.id === myId || before.ids.has(person.id) || (!isOwner(person.role) && person.role !== 'vip' && !person.title && !person.frame)) continue;
      const key = `${roomId}:${person.id}`;
      if (Date.now() - (this.announcedAt.get(key) ?? 0) < FRIEND_QUIET_MS) continue;
      this.announcedAt.set(key, Date.now());
      added.push({ id: ++this.toastId, person });
    }
    if (added.length === 0) return this.state.entrances;
    setTimeout(() => {
      this.set({ entrances: this.state.entrances.filter((entry) => !added.includes(entry)) });
    }, 6000);
    return [...this.state.entrances, ...added].slice(-ENTRANCES);
  }

  /** Compares this answer with the previous one, sounds for what is new and returns the notices to show. */
  private news(data: SyncResponse): Toast[] {
    const before = this.seen;
    this.seen = {
      friends: new Set(data.activeFriends.map(({ person }) => person.id)),
      requests: data.friendRequests,
      unread: new Map(data.threads.map((thread) => [thread.person.id, thread.unread])),
      newsId: data.news.latest?.id ?? before?.newsId ?? null,
      noticeId: data.notices.latest?.id ?? before?.noticeId ?? null,
      friendNoticeId: data.friendNotices.latest?.id ?? before?.friendNoticeId ?? null,
    };
    // The first answer describes how things already were.
    if (!before) return this.state.toasts;

    const fresh: Omit<Toast, 'id'>[] = [];
    for (const { person, roomId } of data.activeFriends) {
      if (!before.friends.has(person.id)) {
        const quiet = Date.now() - (this.announcedAt.get(person.id) ?? 0);
        if (quiet < FRIEND_QUIET_MS) continue;
        this.announcedAt.set(person.id, Date.now());
        const room = findRoom(roomId);
        fresh.push({ kind: 'friend', event: 'friend', person, text: `${person.name} متصل الآن${room ? ` في ${roomLabel(room)}` : ''}` });
      }
    }
    if (data.friendRequests > before.requests) fresh.push({ kind: 'request', event: 'friend', text: 'وصلك طلب صداقة جديد' });
    for (const { person, unread, request } of data.threads) {
      if (unread > (before.unread.get(person.id) ?? 0) && person.id !== this.state.peerId) {
        fresh.push(
          request
            ? { kind: 'talk', event: 'friend', person, text: `${person.name} يريد التحدث معك` }
            : { kind: 'message', event: 'message', person, text: `رسالة خاصة من ${person.name}` }
        );
      }
    }
    for (const [latest, last] of [
      [data.notices.latest, before.noticeId],
      [data.friendNotices.latest, before.friendNoticeId],
    ] as const) {
      // Ranks, titles and rentals have their own message at the bottom of the screen.
      if (!latest || latest.id === last || ['rank', 'rankEnded', 'title', 'titleEnded', 'rent', 'rentEnded'].includes(latest.kind)) continue;
      const event = latest.kind === 'mention' ? 'mention' : latest.kind === 'friend' || latest.kind === 'talk' || latest.kind === 'story' ? 'friend' : 'notice';
      const kind = latest.kind === 'mention' || latest.kind === 'comment' || latest.kind === 'story' ? latest.kind : 'notice';
      fresh.push({ kind, event, person: latest.actor ?? undefined, roomId: latest.roomId, text: noticeText(latest) });
    }
    const { latest: news } = data.news;
    // The strip under the header shows its text.
    const announced = news !== null && news.id !== before.newsId;

    const loudest = LOUDEST.find((event) => (event === 'news' && announced) || fresh.some((toast) => toast.event === event));
    if (loudest && data.me.soundOn) ring(this.state.tones[loudest]);
    if (fresh.length === 0) return this.state.toasts;

    const added = fresh.map((toast) => ({ ...toast, id: ++this.toastId }));
    setTimeout(() => added.forEach(({ id }) => this.dismissToast(id)), 7000);
    // A newer notice about the same thing replaces the older one.
    const kept = this.state.toasts.filter(
      (old) => !added.some((toast) => toast.kind === old.kind && toast.person?.id === old.person?.id)
    );
    return [...kept, ...added].slice(-TOASTS);
  }

  dismissToast = (id: number) => {
    if (this.state.toasts.some((toast) => toast.id === id)) {
      this.set({ toasts: this.state.toasts.filter((toast) => toast.id !== id) });
    }
  };

  private fail(error: unknown) {
    const code = error instanceof ApiError ? error.code : '';
    if (code === 'session_expired' || code === 'guest_expired') {
      this.running = false;
      this.onSessionLost(code);
      return;
    }
    if (code === 'banned') {
      // Keeps asking, so the chat opens by itself when the ban ends.
      this.lastActivityAt = 0;
      this.set({ phase: 'banned', bannedUntil: (error as ApiError).until });
      return;
    }
    if (code !== 'offline') console.error('Chat sync failed', error);
    this.set(this.state.phase === 'ready' ? { connected: false } : { phase: 'failed' });
  }

  retry = () => {
    this.set({ phase: this.state.phase === 'ready' ? 'ready' : 'loading' });
    this.poke();
  };

  openRoom = (roomId: string) => {
    if (roomId === this.state.roomId) return;
    sessionStorage.setItem(ROOM_KEY, roomId);
    this.epoch++;
    this.roomCursor = null;
    this.present = null;
    this.set({ roomId, roomReady: false, system: null, ...EMPTY_ROOM });
    this.poke();
  };

  openThread = (person: Person | null) => {
    if (person?.id === this.state.peerId) return;
    this.epoch++;
    this.peerCursor = null;
    this.set({ peerId: person?.id ?? null, thread: null });
    if (person) this.poke();
  };

  /** Reloads both conversations from scratch, for changes that affect which messages are visible. */
  reload = () => {
    this.epoch++;
    this.roomCursor = this.peerCursor = null;
    this.poke();
  };

  setMe = (me: Me) => this.set({ me });

  /** Shows the new setting at once and puts the old one back if saving fails. */
  saveSettings = async (change: Partial<Settings>): Promise<void> => {
    const before = this.state.me;
    if (!before) return;
    this.setMe({ ...before, ...change });
    try {
      this.setMe((await post<{ me: Me }>('me/settings', change)).me);
      this.poke();
    } catch (error) {
      this.setMe(before);
      throw error;
    }
  };

  setLook = (roomId: string, look: Look) => {
    if (roomId === this.state.roomId) this.set({ look });
  };

  /** The writing box has the refused text back. */
  takeReturned = () => this.set({ returned: null });

  notify = (notice: string | null) => this.set({ notice });

  /** Shows what the automatic system has to say in one conversation, in place of what it said before. */
  tell = (peerId: string | null, text: string) => {
    const roomId = peerId ? null : this.state.roomId;
    const { system } = this.state;
    if (system?.text === text && system.peerId === peerId && system.roomId === roomId) return;
    this.set({ system: { peerId, roomId, text } });
  };
  hideSystem = () => this.set({ system: null });

  send = (peerId: string | null, content: { text: string } | { file: Blob; kind: Exclude<MessageKind, 'text'>; once?: boolean }) => {
    const { me, roomId } = this.state;
    if (!me) return;
    const file = 'file' in content ? content.file : undefined;
    const item: Outgoing = {
      file,
      localUrl: file && URL.createObjectURL(file),
      error: null,
      message: {
        id: crypto.randomUUID(),
        roomId: peerId ? null : roomId,
        recipientId: peerId,
        sender: me,
        kind: 'kind' in content ? content.kind : 'text',
        body: 'text' in content ? content.text : '',
        mediaId: null,
        createdAt: new Date().toISOString(),
        deleted: false,
        viewOnce: 'file' in content && content.once === true,
        opened: false,
      },
    };
    this.set({ outgoing: [...this.state.outgoing, item] });
    void this.deliver(item.message.id);
  };

  private patchOutgoing(id: string, change: (item: Outgoing) => Outgoing) {
    this.set({ outgoing: this.state.outgoing.map((item) => (item.message.id === id ? change(item) : item)) });
  }

  deliver = async (id: string): Promise<void> => {
    const item = this.state.outgoing.find((entry) => entry.message.id === id);
    if (!item) return;
    this.patchOutgoing(id, (entry) => ({ ...entry, error: null }));
    const { roomId, recipientId, kind, body, viewOnce } = item.message;
    try {
      let { mediaId } = item.message;
      if (item.file && !mediaId) {
        mediaId = await (recipientId
          ? upload(item.file, 'dm', { to: recipientId })
          : upload(item.file, 'room', { roomId: roomId ?? undefined }));
        this.patchOutgoing(id, (entry) => ({ ...entry, message: { ...entry.message, mediaId } }));
      }
      const target = roomId ? { roomId } : { to: recipientId };
      await post('messages', { id, kind, ...target, ...(kind === 'text' ? { text: body } : { mediaId, viewOnce }) });
      if (this.state.system) this.hideSystem();
      this.poke();
    } catch (error) {
      if (error instanceof ApiError && RULES.has(error.code)) {
        this.discard(id);
        if (kind === 'text') this.set({ returned: { key: ++this.toastId, peerId: recipientId, text: body, error: '' } });
        this.tell(recipientId, errorText(error));
        this.poke();
        return;
      }
      if (error instanceof ApiError && error.code === 'banned_text') {
        this.discard(id);
        this.set({ returned: { key: ++this.toastId, peerId: recipientId, text: body, error: errorText(error) } });
        return;
      }
      this.patchOutgoing(id, (entry) => ({ ...entry, error: errorText(error) }));
    }
  };

  discard = (id: string) => {
    const item = this.state.outgoing.find((entry) => entry.message.id === id);
    if (item?.localUrl) URL.revokeObjectURL(item.localUrl);
    this.set({ outgoing: this.state.outgoing.filter((entry) => entry.message.id !== id) });
  };

  deleteMessage = async (message: Message): Promise<void> => {
    await post('messages/delete', { id: message.id });
    const without = (list: Message[]) => list.filter((entry) => entry.id !== message.id);
    this.set({
      messages: without(this.state.messages),
      thread: this.state.thread && { ...this.state.thread, messages: without(this.state.thread.messages) },
    });
    this.poke();
  };
}

export const useChatState = (engine: ChatEngine): ChatState => useSyncExternalStore(engine.subscribe, engine.snapshot);
