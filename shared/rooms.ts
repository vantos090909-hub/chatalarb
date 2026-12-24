export type RoomGroup = 'public' | 'arab' | 'world';

export interface Room {
  id: string;
  name: string;
  group: RoomGroup;
  /** Short line shown under the room name. */
  hint: string;
  /** Other spellings people search for. */
  aliases: string;
  /** The country whose flag marks the room, if any. */
  flag: string | null;
  vipOnly: boolean;
  /** Whether the tenant may change the name, colour, background and password, as far as the matrix allows. */
  tenantStyles: boolean;
  /** Read only, except for whoever runs the room. */
  locked: boolean;
  /** Opens with a password. */
  guarded: boolean;
}

export const ROOM_NAME_MAX = 30;
export const ROOM_HINT_MAX = 60;
export const ROOMS_LIMIT = 100;
export const PASSWORD_MIN = 4;
export const PASSWORD_MAX = 40;

export const ROOM_GROUPS: { id: RoomGroup; label: string }[] = [
  { id: 'public', label: 'الغرف العامة' },
  { id: 'arab', label: 'الدول العربية' },
  { id: 'world', label: 'دولية' },
];

/** Everyone's first room, and where people land when theirs closes. It cannot be deleted. */
export const DEFAULT_ROOM_ID = 'general';

/** «في غرفة مصر», but «في الغرفة العامة» for rooms whose name already says what they are. */
export const roomLabel = ({ name }: { name: string }): string => (/^(الغرفة|غرفة|صالة) /.test(name) ? name : `غرفة ${name}`);

/** Folds Arabic spelling variants and ornaments, so «الامارات» finds «الإمارات» and a decorated name equals the plain one. */
export function foldArabic(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىی]/g, 'ي')
    .replace(/[ۄ-ۋ]/g, 'و')
    .replace(/ک/g, 'ك')
    .replace(/[ةۃہھ]/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}
