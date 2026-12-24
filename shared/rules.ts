import { ADMIN_POINTS_CAP, can, type Ability } from './permissions.js';
import type { Award, Frame, MediaPurpose, MessageKind, Relation, Role, Title } from './types.js';
import type { Room } from './rooms.js';

export const NEW_MEMBER_POINTS = 5;
/** The owner's level goes with the rank: it is set for them and nobody changes it. */
export const OWNER_POINTS = 9999;
export const RENAME_LEVEL = 10;
export const RENAME_COST = 1;
export const PROFILE_LEVEL = 10;
/** Where the diamond beside a name starts. */
export const DIAMOND_LEVEL = 20;
/** People up to this level wait a moment each time they open the chat. */
export const FRESH_LEVEL = 20;
export const FRESH_SECONDS = 15;
/** The number on the owner's account. */
export const OWNER_ACCOUNT = 123082783;
export const AGE_MIN = 13;
export const AGE_MAX = 99;
/** Someone whose connection drops still shows in their room, marked as away, for this long. */
export const LINGER_MINUTES = 15;
/** Guests, with their messages and files, are deleted this long after they were last here. */
export const GUEST_HOURS = 72;
/** A member counts as new for this long. */
export const NEW_MEMBER_DAYS = 7;

/** Letters in a name. Marks above and below them are not counted, up to NAME_LENGTH_MAX characters in all. */
export const NAME_MAX = 30;
export const NAME_LENGTH_MAX = 60;
/** The name the owner's account starts with. Nobody else may take it, with or without the ornaments. */
export const OWNER_NAME = 'ﺷۦۘۥۦۘﺨﺼۦۘۥۦۘﻴﺔ ﻣۦۘۥۦۘﺠﻬۦۘۥۦۘﯡﻟۦۘۥۦۘﺔ';
export const TEXT_MAX = 1000;
export const BIO_MAX = 300;
export const STORY_MAX = 200;
export const SONG_TITLE_MAX = 60;
export const STORY_HOURS = 24;
export const COMMENT_MAX = 200;
export const ANNOUNCEMENT_MAX = 200;
/** How long the administration's notices stay in the list. */
export const ANNOUNCEMENT_DAYS = 90;
export const REASON_MAX = 200;
export const CONTACT_MAX = 500;
export const REPORTED_MESSAGES = 10;
/** Public notices a tenant may send to their room in a day. */
export const TENANT_NEWS_PER_DAY = 5;
/** How long before a rank, a title or a rental ends its holder is warned. */
export const WARNING_DAYS = 3;
/** Live voice: each speaker sends to every listener directly, so both are limited. */
export const VOICE_PEOPLE_MAX = 25;
export const VOICE_SPEAKERS_MAX = 6;

/** Light enough to read on every message background. */
export const COLORS: { value: string; name: string }[] = [
  { value: '#e2ba66', name: 'ذهبي' },
  { value: '#4cc7b8', name: 'فيروزي' },
  { value: '#f29a8f', name: 'مرجاني' },
  { value: '#f0a6c8', name: 'وردي' },
  { value: '#c9a8f0', name: 'بنفسجي' },
  { value: '#93b8f5', name: 'أزرق' },
  { value: '#8fd694', name: 'أخضر' },
  { value: '#f2c08a', name: 'خوخي' },
  { value: '#dfe58a', name: 'ليموني' },
];

/** Dark enough for every text colour in the chat. */
export const ROOM_COLORS: { value: string; name: string }[] = [
  { value: '#2a1118', name: 'خمري' },
  { value: '#2a0f26', name: 'توتي' },
  { value: '#1d1433', name: 'بنفسجي' },
  { value: '#0d1b38', name: 'كحلي' },
  { value: '#0a2b36', name: 'بترولي' },
  { value: '#0c2a1c', name: 'زمردي' },
  { value: '#2b1d0c', name: 'بني' },
  { value: '#1c1c20', name: 'فحمي' },
];

/** Letters, digits, spaces and . _ - only: no ornaments, stretched letters or styled alphabets. */
export const PLAIN_NAME = /^[A-Za-z\u00C0-\u024F\u0621-\u063A\u0641-\u064A\u067E\u0686\u0698\u06A4\u06A9\u06AF\u06CC0-9\u0660-\u0669 ._-]+$/;

// Small waw and small yeh count as letters in Unicode, though they are drawn as marks.
const MARK = /[\p{M}\u06E5\u06E6]/u;

/** The start of a name that fits both limits. */
export function fitName(name: string): string {
  let letters = 0;
  let fitted = '';
  for (const char of name) {
    if (!MARK.test(char)) letters++;
    if (letters > NAME_MAX || fitted.length + char.length > NAME_LENGTH_MAX) break;
    fitted += char;
  }
  return fitted;
}

export const POINTS_STEP_MAX = 1000;
export const POINTS_MAX = 1_000_000;

/** Days start at midnight here: today's stars and the daily points limit both follow it. */
export const DAY_ZONE = 'Asia/Riyadh';
export const DAILY_POINTS_DEFAULT = 20;
export const DAILY_POINTS_MAX = 1000;
export const TERM_MAX = 60;
export const TERMS_LIMIT = 500;
export const SANCTION_MINUTES: { minutes: number; label: string }[] = [
  { minutes: 10, label: '10 دقائق' },
  { minutes: 60, label: 'ساعة' },
  { minutes: 24 * 60, label: 'يوم' },
  { minutes: 7 * 24 * 60, label: 'أسبوع' },
];

/** 0 is for good. */
export const BAN_MINUTES: { minutes: number; label: string }[] = [
  { minutes: 60, label: 'ساعة' },
  { minutes: 24 * 60, label: 'يوم' },
  { minutes: 7 * 24 * 60, label: 'أسبوع' },
  { minutes: 30 * 24 * 60, label: 'شهر' },
  { minutes: 0, label: 'دائم' },
];

const MB = 1024 * 1024;
/** One upload request. Netlify Functions accept request bodies up to 6 MB after base64 encoding. */
export const CHUNK_BYTES = 3 * MB;
export const MEDIA_LIMITS: Record<'image' | 'video' | 'audio', number> = {
  image: 6 * MB,
  video: 16 * MB,
  audio: 10 * MB,
};

export const MEDIA_TYPES: Record<'image' | 'video' | 'audio', string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  audio: ['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/wav', 'audio/x-m4a', 'audio/x-wav'],
};

export const ROLE_LABELS: Record<Role, string> = {
  guest: 'زائر',
  member: 'عضو',
  vip: 'عضو مميز',
  moderator: 'مشرف',
  admin: 'أدمن',
  advisor: 'مستشار',
  coowner: 'مالك',
  owner: 'المالك',
};

export const RELATIONS: Record<Relation, string> = {
  single: 'أعزب / عزباء',
  engaged: 'مخطوب / مخطوبة',
  married: 'متزوج / متزوجة',
  divorced: 'مطلق / مطلقة',
  widowed: 'أرمل / أرملة',
};

/** Royal titles, given by the owner for a period. They carry the VIP privileges but no authority over others. */
export const TITLES: Record<Title, { label: string; definite: string }> = {
  king: { label: 'ملك', definite: 'الملك' },
  queen: { label: 'ملكة', definite: 'الملكة' },
  prince: { label: 'أمير', definite: 'الأمير' },
  princess: { label: 'أميرة', definite: 'الأميرة' },
  sultan: { label: 'سلطان', definite: 'السلطان' },
  sheikh: { label: 'شيخ', definite: 'الشيخ' },
  sheikha: { label: 'شيخة', definite: 'الشيخة' },
};

/** Honours for anyone, guests included. They are only for show: no privileges come with them. */
export const AWARDS: Record<Award, { label: string; icon: string }> = {
  crown: { label: 'تاج', icon: '👑' },
  gem: { label: 'ماسة', icon: '💎' },
  lion: { label: 'أسد', icon: '🦁' },
  eagle: { label: 'نسر', icon: '🦅' },
  trophy: { label: 'كأس', icon: '🏆' },
  medal: { label: 'وسام', icon: '🎖️' },
  star: { label: 'نجمة', icon: '⭐' },
  flame: { label: 'شعلة', icon: '🔥' },
  horse: { label: 'حصان', icon: '🐎' },
  swords: { label: 'سيفان', icon: '⚔️' },
  moon: { label: 'هلال', icon: '🌙' },
  rose: { label: 'وردة', icon: '🌹' },
};

/** Frames an owner gives by hand. The lion is not among them: it belongs to the first owner. */
export const FRAMES: Record<Exclude<Frame, 'lion'>, string> = {
  eagle: 'النسر',
  rose: 'الوردة',
  gold: 'الذهب',
  diamond: 'الألماس',
  fire: 'النار',
};

const RANK: Record<Role, number> = { guest: 0, member: 1, vip: 2, moderator: 3, admin: 4, advisor: 5, coowner: 6, owner: 7 };

interface Ranked {
  role: Role;
  title: Title | null;
}
interface Standing extends Ranked {
  points: number;
}
interface Place {
  role: Role;
  adminOf: string[];
}
/** Someone acting: their abilities come from the owner's permission matrix. */
interface Actor extends Place {
  can: Ability[];
}

export const isStaff = (role: Role) => RANK[role] >= RANK.moderator;
/** Who waits before entering: levels up to 20, guests among them. Staff and owners never do. */
export const waitsToEnter = ({ role, points }: { role: Role; points: number }) => !isStaff(role) && points <= FRESH_LEVEL;
/** The first owner and anyone they made an owner. */
export const isOwner = (role: Role) => RANK[role] >= RANK.coowner;
/** Authority works downwards only, so nobody can touch the first owner. */
export const outranks = (actor: { role: Role }, target: { role: Role }) => RANK[actor.role] > RANK[target.role];
/** VIP, a royal title, or staff. */
export const isPrivileged = ({ role, title }: Ranked) => role !== 'guest' && (title !== null || RANK[role] >= RANK.vip);

const adminOf = (person: Place, roomId: string) => person.adminOf.includes(roomId);
export const canEnter = (person: Place & Ranked, room: Room) => !room.vipOnly || isPrivileged(person) || adminOf(person, room.id);
/** A locked room takes messages only from its tenant and from whoever manages rooms. */
export const canWriteIn = (person: Actor, room: Room) =>
  can(person, 'writeRoom') && (!room.locked || can(person, 'rooms') || adminOf(person, room.id));
/** Authority inside one room. A tenant has it only in the room they rent. */
const roomPower = ({ role, adminOf: rented }: Place, roomId: string) =>
  isStaff(role) ? RANK[role] : rented.includes(roomId) ? 2.5 : 0;
export const canRunRoom = (person: Actor, roomId: string) =>
  can(person, 'sanction') || can(person, 'rooms') || adminOf(person, roomId);
const ROOM_ABILITY = { name: 'nameRoom', color: 'colorRoom', image: 'paintRoom', password: 'guardRoom' } as const;
export type RoomPart = keyof typeof ROOM_ABILITY;
/**
 * A room's name, colour, background and password: whoever manages rooms, and a tenant in the rented room as far as
 * both the matrix and that room's own setting allow. Nobody else's room is ever open to a tenant.
 */
export const canCustomize = (person: Actor, room: Pick<Room, 'id' | 'tenantStyles'>, part: RoomPart) =>
  can(person, 'rooms') || (room.tenantStyles && adminOf(person, room.id) && can(person, ROOM_ABILITY[part]));
export const roomParts = (person: Actor, room: Pick<Room, 'id' | 'tenantStyles'>): RoomPart[] =>
  (Object.keys(ROOM_ABILITY) as RoomPart[]).filter((part) => canCustomize(person, room, part));
/** The password stops everyone but the owner, whoever manages rooms, and the tenant. */
export const needsPassword = (person: Actor, room: Pick<Room, 'id' | 'guarded'>) =>
  room.guarded && !can(person, 'rooms') && !adminOf(person, room.id);
/** Speaking in the live voice follows the same lock as writing. */
export const canSpeakIn = (person: Actor, room: Room) =>
  can(person, 'speak') && (!room.locked || can(person, 'rooms') || adminOf(person, room.id));
/** A public notice for one room. */
export const canAnnounceIn = (person: Actor, roomId: string) => can(person, 'rooms') || adminOf(person, roomId);
/** Who may take a public notice back. */
export const canRemoveNews = (person: Actor, { roomId }: { roomId: string | null }) =>
  roomId ? canAnnounceIn(person, roomId) : can(person, 'broadcast');
/** Kicking and muting. '*' is every room at once, for staff only. */
export const canSanction = (actor: Actor, target: Place, roomId: string) =>
  target.role !== 'owner' &&
  (can(actor, 'sanction') || adminOf(actor, roomId)) &&
  roomPower(actor, roomId) > roomPower(target, roomId);
/** Whether `actor` may delete a room message written by `target`. */
export const canDeleteFrom = (actor: Actor, target: Place, roomId: string) =>
  actor.role === 'owner' ||
  (target.role !== 'owner' &&
    ((can(actor, 'erase') && RANK[actor.role] >= RANK[target.role]) || (adminOf(actor, roomId) && !isStaff(target.role))));
/** A tenant's gifts of points: to members, not to the owner or guests, and only in the rented room. */
export const canGift = (actor: Place, target: { role: Role }, roomId: string) =>
  adminOf(actor, roomId) && target.role !== 'guest' && target.role !== 'owner';
/** The owner renames freely; everyone else needs the level and pays for it. */
export const canRename = (person: { role: Role; points: number; can: Ability[] }) =>
  person.role === 'owner' || (can(person, 'rename') && person.points >= RENAME_LEVEL);
/** Picture, bio and story. */
export const canDecorateProfile = (person: Standing) =>
  isPrivileged(person) || (person.role !== 'guest' && person.points >= PROFILE_LEVEL);
export const canHaveSong = (person: Ranked) => isPrivileged(person);

const MEDIA_ABILITY = {
  room: { image: 'roomImage', video: 'roomVideo', audio: 'roomAudio' },
  private: { image: 'privateImage', video: 'privateVideo', audio: 'privateAudio' },
} as const;
export const canPost = (person: { can: Ability[] }, place: 'room' | 'private', kind: 'image' | 'video' | 'audio') =>
  can(person, MEDIA_ABILITY[place][kind]);

/** Another person's points. An administrator only raises members, up to ADMIN_POINTS_CAP. */
export const canChangePoints = (actor: Actor, target: { role: Role }) =>
  can(actor, 'points') && outranks(actor, target) && (can(actor, 'allPoints') || target.role !== 'guest');
export const pointsCap = (actor: { can: Ability[] }) => (can(actor, 'allPoints') ? POINTS_MAX : ADMIN_POINTS_CAP);
/** Another person's name, at any level and at no cost. */
export const canRenameOthers = (actor: Actor, target: { role: Role }) => can(actor, 'names') && outranks(actor, target);
export const canBan = (actor: Actor, target: { role: Role }) => can(actor, 'ban') && outranks(actor, target);
export const canBanIp = (actor: Actor, target: { role: Role }) => can(actor, 'banIp') && outranks(actor, target);
/** Who sees where a person connects from and which bans hold them. */
export const canSeeAccess = (actor: Actor, target: { role: Role }) =>
  outranks(actor, target) && (can(actor, 'ban') || can(actor, 'banIp') || can(actor, 'unbanIp'));
export const canChangeRole = (actor: Actor, target: { role: Role }) => can(actor, 'roles') && outranks(actor, target);
/** Royal titles are for registered people. */
export const canChangeTitle = (actor: Actor, target: { role: Role }) => canChangeRole(actor, target) && target.role !== 'guest';
/** Frames are for registered people below the giver. */
export const canFrame = (actor: { role: Role }, target: { role: Role }) =>
  isOwner(actor.role) && outranks(actor, target) && target.role !== 'guest';
/** Awards go to anyone below the giver, guests included. The first owner may wear them too. */
export const canAward = (actor: Actor, target: { role: Role }) => can(actor, 'awards') && (actor.role === 'owner' || outranks(actor, target));
export const canRentTo = (actor: Actor, target: { role: Role }) => can(actor, 'rooms') && target.role !== 'owner';

const ROLE_ORDER: Role[] = ['coowner', 'advisor', 'admin', 'moderator', 'vip', 'member', 'guest'];
/** The ranks someone may give: only those below their own. */
export const assignableRoles = (actor: { role: Role }): Role[] => ROLE_ORDER.filter((role) => outranks(actor, { role }));

export function mediaKindOf(type: string): 'image' | 'video' | 'audio' | null {
  const base = type.split(';')[0].trim().toLowerCase();
  for (const kind of ['image', 'video', 'audio'] as const) {
    if (MEDIA_TYPES[kind].includes(base)) return kind;
  }
  return null;
}

export function kindAllowedFor(purpose: MediaPurpose, kind: MessageKind): boolean {
  if (purpose === 'song') return kind === 'audio';
  if (purpose === 'story' || purpose === 'avatar' || purpose === 'backdrop' || purpose === 'icon') return kind === 'image';
  return kind !== 'text';
}
