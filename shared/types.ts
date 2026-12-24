export type Role = 'guest' | 'member' | 'vip' | 'moderator' | 'admin' | 'owner';
export type Title = 'king' | 'queen' | 'prince' | 'princess' | 'sultan' | 'sheikh' | 'sheikha';
export type Award =
  | 'crown' | 'gem' | 'lion' | 'eagle' | 'trophy' | 'medal' | 'star' | 'flame' | 'horse' | 'swords' | 'moon' | 'rose';
export type MessageKind = 'text' | 'image' | 'video' | 'audio';
export type MediaPurpose = 'dm' | 'room' | 'song' | 'story' | 'avatar' | 'backdrop';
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
  online?: boolean;
  country: string | null;
  gender: Gender;
  /** Rooms this person rents and runs now. */
  adminOf: string[];
  avatarId: string | null;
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
}

export type Settings = Pick<
  Me,
  'dmClosed' | 'blockMedia' | 'hideFriends' | 'soundOn' | 'nameColor' | 'textColor' | 'country' | 'gender'
>;

export interface Story {
  text: string;
  mediaId: string | null;
  postedAt: string;
}

export interface PersonProfile extends Person {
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
  rentals: Rental[];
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
export type DmBlock = 'ignoredByMe' | 'closedByMe' | 'unavailable' | null;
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
}

/** A message the administration sends to everyone. */
export interface Announcement {
  id: string;
  text: string;
  author: string;
  createdAt: string;
}

export interface ActiveFriend {
  person: Person;
  roomId: string | null;
  storyAt: string | null;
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
  | 'welcome' | 'grant' | 'gift' | 'rename' | 'rank' | 'rankEnded' | 'title' | 'titleEnded' | 'award' | 'awardEnded' | 'rent' | 'rentEnded';

export interface Operation {
  id: string;
  kind: OperationKind;
  actor: Person | null;
  target: Person;
  roomId: string | null;
  delta: number;
  balance: number | null;
  role: Role | null;
  title: Title | null;
  award: Award | null;
  until: string | null;
  createdAt: string;
}

/** Something that happened to one person: a call by name, a new friend, or a change to points, rank or room. */
export interface Notice {
  id: string;
  kind: 'mention' | 'friend' | 'reply' | Exclude<OperationKind, 'welcome' | 'rename'>;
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

export interface FoundPerson {
  person: Person;
  /** The room they are in now, if they are online. */
  roomId: string | null;
}

export interface SyncResponse {
  now: string;
  me: Me;
  room: {
    id: string;
    messages: Message[];
    people: Person[];
    pinned: Message | null;
    /** While set, this person can read the room but not write in it. */
    mutedUntil: string | null;
    look: Look | null;
  } | null;
  /** Set when this person was removed from the requested room. */
  kickedUntil: string | null;
  stars: Star[];
  counts: Record<string, number>;
  threads: Thread[];
  thread: OpenThread | null;
  friendRequests: number;
  /** Unread notices, and the newest of them. */
  notices: { unread: number; latest: Notice | null };
  activeFriends: ActiveFriend[];
  announcement: Announcement | null;
  /** Open abuse reports; always 0 for people who cannot read them. */
  openReports: number;
  /** Unanswered contact messages; always 0 for anyone but the owner. */
  openContacts: number;
}

export interface FriendsResponse {
  friends: Person[];
  received: Person[];
  sent: Person[];
}
