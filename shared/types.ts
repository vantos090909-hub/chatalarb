import type { AppIdentity } from './app.js';
import type { Ability, Display } from './permissions.js';
import type { Room } from './rooms.js';
import type { Tones } from './tones.js';

export type Role = 'guest' | 'member' | 'vip' | 'moderator' | 'admin' | 'advisor' | 'coowner' | 'owner';
export type Relation = 'single' | 'engaged' | 'married' | 'divorced' | 'widowed';
export type Title = 'king' | 'queen' | 'prince' | 'princess' | 'sultan' | 'sheikh' | 'sheikha';
export type Award =
  | 'crown' | 'gem' | 'lion' | 'eagle' | 'trophy' | 'medal' | 'star' | 'flame' | 'horse' | 'swords' | 'moon' | 'rose';
/** A frame around the picture. The lion is the first owner's alone and cannot be given. */
export type Frame = 'lion' | 'eagle' | 'rose' | 'gold' | 'diamond' | 'fire';
export type MessageKind = 'text' | 'image' | 'video' | 'audio';
export type MediaPurpose = 'dm' | 'room' | 'song' | 'story' | 'avatar' | 'backdrop' | 'icon';
export type FriendState = 'none' | 'friends' | 'sent' | 'received';

/** null means neutral: the person did not say. */
export type Gender = 'male' | 'female' | null;

/** What anyone may see about a person. */
export interface Person {
  id: string;
  name: string;
  role: Role;
  /** A royal title in force now. */
  title: Title | null;
  /** Crowns and medals shown beside the name, for members and guests alike. */
  awards: Award[];
  /** The level is the points balance: 10 points is level 10. */
  points: number;
  /** Connected, or gone for less than LINGER_MINUTES. */
  online?: boolean;
  /** Still shown, though the connection dropped. */
  away?: boolean;
  country: string | null;
  gender: Gender;
  /** Rooms this person rents and runs now. */
  adminOf: string[];
  avatarId: string | null;
  frame: Frame | null;
  nameColor: string | null;
  textColor: string | null;
}

export interface Me extends Person {
  dmClosed: boolean;
  blockMedia: boolean;
  hideFriends: boolean;
  soundOn: boolean;
  /** When a rank granted for a period ends. */
  roleEndsAt: string | null;
  /** What ends within the next three days. */
  endings: Ending[];
  /** Signed in with an email address, and not a guest the owner promoted. */
  registered: boolean;
  /** The number on the account, for the profile link. */
  no: number;
  age: number | null;
  relation: Relation | null;
  /** What this person may do now. */
  can: Ability[];
}

export interface Ending {
  kind: 'rank' | 'title' | 'rent';
  roomId: string | null;
  endsAt: string;
}

export type Settings = Pick<
  Me,
  'dmClosed' | 'blockMedia' | 'hideFriends' | 'soundOn' | 'nameColor' | 'textColor' | 'country' | 'gender' | 'age' | 'relation'
>;

export interface Story {
  text: string;
  mediaId: string | null;
  postedAt: string;
}

export interface PersonProfile extends Person {
  no: number;
  age: number | null;
  relation: Relation | null;
  joinedAt: string;
  lastSeenAt: string;
  /** The room they are in now, if they are online. */
  roomId: string | null;
  bio: string;
  song: { mediaId: string; title: string } | null;
  story: Story | null;
  /** null when the person hides their friends. */
  friends: Person[] | null;
  friendState: FriendState;
  ignored: boolean;
  /** Filled in for the person themselves and for the owner. */
  roleEndsAt: string | null;
  titleEndsAt: string | null;
  /** Who last changed this person's rank, for those who may change it. */
  rankedBy: { name: string; role: Role; at: string } | null;
  rentals: Rental[];
  /** Only for those who may ban. */
  access: Access | null;
}

/** Where someone connects from, and whether they are banned. */
export interface Access {
  ip: string | null;
  /** Other people seen at the same address. */
  sharedBy: number;
  /** Bans in force on the account and on its addresses. */
  bans: Pick<Ban, 'id' | 'ip' | 'reason' | 'until'>[];
}

/** With an address, that address is banned and the person is whose it was; without one the account is. */
export interface Ban {
  id: string;
  ip: string | null;
  name: string;
  reason: string;
  person: Person | null;
  until: string | null;
  createdAt: string;
}

export interface Message {
  id: string;
  roomId: string | null;
  recipientId: string | null;
  sender: Person;
  kind: MessageKind;
  body: string;
  mediaId: string | null;
  createdAt: string;
  deleted: boolean;
  /** A private file that opens one time. Its mediaId is not sent. */
  viewOnce: boolean;
  opened: boolean;
}

export interface Thread {
  person: Person;
  unread: number;
  lastAt: string;
  preview: string;
  /** Someone new asking to talk; it waits for an answer. */
  request: boolean;
}

/** Why the open private conversation refuses messages or media, if it does. */
export type DmBlock = 'ignoredByMe' | 'closedByMe' | 'unavailable' | 'notAllowed' | null;
export type MediaBlock = 'guest' | 'disabledByMe' | 'disabledByThem' | null;

export interface OpenThread {
  person: Person;
  messages: Message[];
  /** Messages up to this moment were deleted for both sides. */
  clearedAt: string | null;
  block: DmBlock;
  mediaBlock: MediaBlock;
  /** I have not answered this person's request to talk. */
  request: boolean;
  /** They have not answered mine. */
  awaiting: boolean;
  /** The other side has read what was sent up to this moment. */
  readAt: string | null;
}

export type Audience = 'all' | 'guests' | 'members' | 'tenants';

/** A public notice: from the administration to everyone or one kind of people, or from a tenant to their room. */
export interface Announcement {
  id: string;
  audience: Audience;
  roomId: string | null;
  text: string;
  author: string;
  createdAt: string;
}

export interface ActiveFriend {
  person: Person;
  roomId: string | null;
  storyAt: string | null;
}

/** What someone wrote under a friend's story. */
export interface StoryComment {
  id: string;
  author: Person;
  text: string;
  createdAt: string;
  /** The reader may delete it. */
  removable: boolean;
}

/** One story on the wall, with its comments oldest first. */
export interface WallStory extends Story {
  id: string;
  person: Person;
  /** Whether the reader may take the whole story down: its poster and the first owner. */
  removable: boolean;
  comments: StoryComment[];
}

export interface StoriesResponse {
  /** The reader's own story first, then the newest. */
  stories: WallStory[];
  /** Why the reader may not write comments now, if so. */
  closed: 'muted' | 'off' | null;
}

export type ReportSource = 'room' | 'private';

export interface ReportedMessage {
  id: string;
  senderId: string;
  senderName: string;
  kind: MessageKind;
  body: string;
  mediaId: string | null;
  createdAt: string;
}

export interface Report {
  id: string;
  source: ReportSource;
  roomId: string | null;
  reason: string;
  messages: ReportedMessage[];
  createdAt: string;
  reporter: Person;
  target: Person;
}

/** A room let to a member until a date. */
export interface Rental {
  roomId: string;
  endsAt: string;
  dailyPoints: number;
  /** Points the tenant handed out today. */
  usedToday: number;
}

export type SanctionKind = 'kick' | 'mute';

export interface Sanction {
  /** '*' is every room. */
  roomId: string;
  person: Person;
  kind: SanctionKind;
  until: string;
}

/** What the people who run a room see about it. */
export interface RoomControl {
  sanctions: Sanction[];
  tenant: Person | null;
  rental: Rental | null;
}

/** One of today's top three earners. */
export interface Star {
  person: Person;
  points: number;
}

export type OperationKind =
  | 'welcome' | 'grant' | 'gift' | 'rename' | 'renamed' | 'ban' | 'unban' | 'banIp' | 'unbanIp' | 'rank' | 'rankEnded' | 'title' | 'titleEnded'
  | 'rent' | 'rentEnded' | 'roomAdded' | 'roomEdited' | 'roomRemoved' | 'roomLocked' | 'roomOpened' | 'roomCleared' | 'roomStyled' | 'roomGuarded' | 'roomUnguarded'
  | 'award' | 'awardEnded' | 'frame' | 'frameRemoved' | 'kick' | 'mute' | 'lifted' | 'erased' | 'chatCleared' | 'watch' | 'news' | 'newsRemoved' | 'reportClosed'
  | 'policy' | 'terms' | 'radio' | 'tones' | 'entry' | 'app' | 'guestsCleaned' | 'bot';

export interface Operation {
  id: string;
  kind: OperationKind;
  actor: Person | null;
  target: Person | null;
  roomId: string | null;
  delta: number;
  balance: number | null;
  role: Role | null;
  title: Title | null;
  award: Award | null;
  until: string | null;
  /** Names as they were: a room, an address, the old and new name. */
  note: string;
  createdAt: string;
}

/** Something that happened to one person: a call by name, a new friend, or a change to points, rank or room. */
export interface Notice {
  id: string;
  kind: 'mention' | 'award' | 'awardEnded' | 'friend' | 'talk' | 'reply' | 'comment' | 'story' | 'frame' | 'frameRemoved' | 'grant' | 'gift' | 'renamed' | 'rank' | 'rankEnded' | 'title' | 'titleEnded' | 'rent' | 'rentEnded';
  actor: Person | null;
  roomId: string | null;
  text: string;
  delta: number;
  role: Role | null;
  title: Title | null;
  award: Award | null;
  until: string | null;
  createdAt: string;
  unread: boolean;
}

/** A colour and a picture behind a room or the entry screen. */
export interface Look {
  color: string | null;
  imageId: string | null;
}

/** What someone wrote to the owner through the contact form. */
export interface ContactMessage {
  id: string;
  person: Person;
  text: string;
  createdAt: string;
}

export interface Subscriptions {
  ranks: { person: Person; endsAt: string | null }[];
  titles: { person: Person; endsAt: string | null }[];
  rentals: (Rental & { person: Person })[];
}

/** A room as the owner manages it. */
export interface ManagedRoom extends Room {
  tenant: Person | null;
  rentEndsAt: string | null;
  look: Look | null;
}

export interface MemberStats {
  all: number;
  ranks: number;
  titles: number;
  members: number;
  guests: number;
  level10: number;
  level20: number;
  /** Guests away long enough to be deleted. */
  oldGuests: number;
}

/** A private conversation in the owner's review. */
export interface PrivateChat {
  a: Person;
  b: Person;
  preview: string;
  lastAt: string;
}

/** A picture, video or recording in the owner's review of files. */
export interface MediaItem {
  id: string;
  messageId: string;
  kind: 'image' | 'video' | 'audio';
  roomId: string | null;
  sender: Person;
  recipient: Person | null;
  viewOnce: boolean;
  createdAt: string;
}

/** Rooms, sounds, the chat's name and icon, and what is switched on, sent only when they changed. */
export interface SiteSetup {
  version: string;
  rooms: Room[];
  tones: Tones;
  display: Display;
  app: AppIdentity;
}

export interface FoundPerson {
  person: Person;
  /** The room they are in now, if they are online. */
  roomId: string | null;
}

export interface SyncResponse {
  now: string;
  site: SiteSetup | null;
  me: Me;
  room: {
    id: string;
    messages: Message[];
    people: Person[];
    pinned: Message | null;
    /** While set, this person can read the room but not write in it. */
    mutedUntil: string | null;
    look: Look | null;
    /** Messages up to this moment were deleted. */
    clearedAt: string | null;
    voice: { people: number; speakers: number };
  } | null;
  /** The requested room asks this person for its password. */
  passwordNeeded: boolean;
  /** Set when this person was removed from the requested room. */
  kickedUntil: string | null;
  stars: Star[];
  counts: Record<string, number>;
  threads: Thread[];
  thread: OpenThread | null;
  friendRequests: number;
  /** Unread notices, and the newest of them. */
  notices: { unread: number; latest: Notice | null };
  /** The same for accepted friendships and talks, which members see at the top. */
  friendNotices: { unread: number; latest: Notice | null };
  activeFriends: ActiveFriend[];
  /** The same for public notices. */
  news: { unread: number; latest: Announcement | null };
  /** Open abuse reports; always 0 for people who cannot read them. */
  openReports: number;
  /** Unanswered contact messages; always 0 for anyone but the owner. */
  openContacts: number;
}

export interface VoiceSeat {
  session: string;
  person: Person;
  speaking: boolean;
  /** The reader ignores this person and does not hear them. */
  ignored: boolean;
}

/** What two browsers send each other through the server to connect. */
export interface VoiceSignal {
  link: string;
  type: 'offer' | 'answer';
  sdp: string;
}

export interface VoiceResponse {
  seats: VoiceSeat[];
  signals: { from: string; data: VoiceSignal }[];
  /** Whether the server counts this person as speaking now. */
  speaking: boolean;
  /** Why they may not speak, if they asked to. */
  refused: 'muted' | 'voice_off' | 'voice_full' | null;
}

export interface FriendsResponse {
  friends: Person[];
  received: Person[];
  sent: Person[];
}
