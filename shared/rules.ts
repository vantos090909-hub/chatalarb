import type { Award, MediaPurpose, MessageKind, Role, Title } from './types.js';
import type { Room } from './rooms.js';

export const NEW_MEMBER_POINTS = 5;
export const RENAME_LEVEL = 10;
export const RENAME_COST = 1;
export const PROFILE_LEVEL = 10;
export const ROOM_MEDIA_LEVEL = 20;
export const FRIENDS_LEVEL = 5;
/** Guests, with their messages and files, are deleted this long after they were last here. */
export const GUEST_HOURS = 72;
/** A member counts as new for this long. */
export const NEW_MEMBER_DAYS = 7;

export const NAME_MAX = 30;
export const TEXT_MAX = 1000;
export const BIO_MAX = 300;
export const STORY_MAX = 200;
export const SONG_TITLE_MAX = 60;
export const STORY_HOURS = 24;
export const ANNOUNCEMENT_MAX = 200;
export const ANNOUNCEMENT_HOURS = 24;
export const REASON_MAX = 200;
export const CONTACT_MAX = 500;
export const REPORTED_MESSAGES = 10;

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
export const POINTS_STEP_MAX = 1000;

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
  vip: 'VIP',
  moderator: 'مشرف',
  admin: 'إداري',
  owner: 'المالك',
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

const RANK: Record<Role, number> = { guest: 0, member: 1, vip: 2, moderator: 3, admin: 4, owner: 5 };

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

export const isStaff = (role: Role) => RANK[role] >= RANK.moderator;
/** VIP, a royal title, or staff. */
export const isPrivileged = ({ role, title }: Ranked) => role !== 'guest' && (title !== null || RANK[role] >= RANK.vip);

export const canEnter = (person: Place & Ranked, room: Room) =>
  !room.vipOnly || isPrivileged(person) || person.adminOf.includes(room.id);
/** Authority inside one room. A tenant has it only in the room they rent. */
const roomPower = ({ role, adminOf }: Place, roomId: string) =>
  isStaff(role) ? RANK[role] : adminOf.includes(roomId) ? 2.5 : 0;
export const canRunRoom = (person: Place, roomId: string) => roomPower(person, roomId) > 0;
/** A room's colour and background: the owner anywhere, a tenant in the rented room, and no other staff. */
export const canStyleRoom = (person: Place, roomId: string) => person.role === 'owner' || adminOf(person, roomId);
/** Kicking and muting work downwards only, so nobody can touch the owner. */
export const canSanction = (actor: Place, target: Place, roomId: string) =>
  target.role !== 'owner' && roomPower(actor, roomId) > roomPower(target, roomId);
/** Whether `actor` may delete a room message written by `target`. */
export const canDeleteFrom = (actor: Place, target: Place, roomId: string) =>
  actor.role === 'owner' ||
  (target.role !== 'owner' && (isStaff(actor.role) || (adminOf(actor, roomId) && !isStaff(target.role))));
const adminOf = (person: Place, roomId: string) => person.adminOf.includes(roomId);
/** A tenant's gifts of points: to members, not to the owner or guests, and only in the rented room. */
export const canGift = (actor: Place, target: { role: Role }, roomId: string) =>
  adminOf(actor, roomId) && target.role !== 'guest' && target.role !== 'owner';
/** The owner renames freely; everyone else needs the level and pays for it. */
export const canRename = ({ role, points }: { role: Role; points: number }) =>
  role === 'owner' || (role !== 'guest' && points >= RENAME_LEVEL);
/** Picture, bio and story. */
export const canDecorateProfile = (person: Standing) =>
  isPrivileged(person) || (person.role !== 'guest' && person.points >= PROFILE_LEVEL);
export const canHaveSong = (person: Ranked) => isPrivileged(person);
export const canPostRoomMedia = (person: Standing) =>
  isPrivileged(person) || (person.role !== 'guest' && person.points >= ROOM_MEDIA_LEVEL);
export const canHaveFriends = (person: Standing) =>
  isPrivileged(person) || (person.role !== 'guest' && person.points >= FRIENDS_LEVEL);
export const canUseColors = (role: Role) => role !== 'guest';
export const canBroadcast = (role: Role) => RANK[role] >= RANK.admin;
/** The owner and administrators give awards. */
export const canGiveAwards = (role: Role) => RANK[role] >= RANK.admin;
/** An administrator's awards go downwards only, so nobody but the owner touches the owner's. */
export const canAward = (actor: { role: Role }, target: { role: Role }) =>
  actor.role === 'owner' || (canGiveAwards(actor.role) && RANK[actor.role] > RANK[target.role]);
/** Only the owner manages points and ranks. */
export const canManageMembers = (role: Role) => role === 'owner';
export const canChangePoints = (actor: { role: Role }, target: { role: Role }) =>
  canManageMembers(actor.role) && target.role !== 'guest';
export const ASSIGNABLE_ROLES: Role[] = ['member', 'vip', 'moderator', 'admin'];
export const canChangeRole = (actor: { role: Role }, target: { role: Role }) =>
  canManageMembers(actor.role) && target.role !== 'guest' && target.role !== 'owner';

export function mediaKindOf(type: string): 'image' | 'video' | 'audio' | null {
  const base = type.split(';')[0].trim().toLowerCase();
  for (const kind of ['image', 'video', 'audio'] as const) {
    if (MEDIA_TYPES[kind].includes(base)) return kind;
  }
  return null;
}

export function kindAllowedFor(purpose: MediaPurpose, kind: MessageKind): boolean {
  if (purpose === 'song') return kind === 'audio';
  if (purpose === 'story' || purpose === 'avatar' || purpose === 'backdrop') return kind === 'image';
  if (purpose === 'room') return kind === 'image' || kind === 'audio';
  return kind !== 'text';
}
