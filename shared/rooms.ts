export type RoomGroup = 'public' | 'arab' | 'world';

export interface Room {
  id: string;
  name: string;
  group: RoomGroup;
  /** Short line shown under the room name. */
  hint: string;
  /** Other spellings people search for. */
  aliases?: string;
  vipOnly?: boolean;
}

export const ROOM_GROUPS: { id: RoomGroup; label: string }[] = [
  { id: 'public', label: 'الغرف العامة' },
  { id: 'arab', label: 'الدول العربية' },
  { id: 'world', label: 'دولية' },
];

const country = (id: string, name: string, hint: string, aliases = ''): Room => ({
  id,
  name,
  hint,
  aliases,
  group: 'arab',
});

export const ROOMS: Room[] = [
  { id: 'general', name: 'الغرفة العامة', group: 'public', hint: 'للجميع، بلا موضوع محدد' },
  { id: 'vip', name: 'صالة VIP', group: 'public', hint: 'لرتبة VIP والألقاب والإدارة', aliases: 'في اي بي مميز', vipOnly: true },
  { id: 'youth', name: 'الشباب', group: 'public', hint: 'دراسة وعمل ورياضة' },
  { id: 'music', name: 'الموسيقى', group: 'public', hint: 'طرب وأغانٍ جديدة', aliases: 'اغاني music' },
  { id: 'games', name: 'الألعاب', group: 'public', hint: 'منافسات وفرق لعب', aliases: 'قيمز games' },
  country('sa', 'السعودية', 'أهل المملكة', 'saudi الرياض جدة'),
  country('eg', 'مصر', 'أهل مصر', 'egypt القاهرة'),
  country('iq', 'العراق', 'أهل العراق', 'iraq بغداد'),
  country('sy', 'سوريا', 'أهل سوريا', 'syria سورية دمشق'),
  country('lb', 'لبنان', 'أهل لبنان', 'lebanon بيروت'),
  country('jo', 'الأردن', 'أهل الأردن', 'jordan عمان'),
  country('ma', 'المغرب', 'أهل المغرب', 'morocco الرباط'),
  country('dz', 'الجزائر', 'أهل الجزائر', 'algeria'),
  country('tn', 'تونس', 'أهل تونس', 'tunisia'),
  country('ae', 'الإمارات', 'أهل الإمارات', 'uae emirates دبي ابوظبي'),
  country('kw', 'الكويت', 'أهل الكويت', 'kuwait'),
  country('qa', 'قطر', 'أهل قطر', 'qatar الدوحة'),
  country('bh', 'البحرين', 'أهل البحرين', 'bahrain المنامة'),
  country('om', 'عُمان', 'أهل عُمان', 'oman مسقط'),
  country('ye', 'اليمن', 'أهل اليمن', 'yemen صنعاء عدن'),
  country('ps', 'فلسطين', 'أهل فلسطين', 'palestine القدس غزة'),
  country('ly', 'ليبيا', 'أهل ليبيا', 'libya طرابلس'),
  country('sd', 'السودان', 'أهل السودان', 'sudan الخرطوم'),
  { id: 'world', name: 'دولية / أوروبا', group: 'world', hint: 'العرب في المهجر والعالم', aliases: 'europe world اوربا المهجر' },
];

export const DEFAULT_ROOM_ID = 'general';

export const findRoom = (id: string | null | undefined): Room | undefined => ROOMS.find((room) => room.id === id);

/** «في غرفة مصر», but «في الغرفة العامة» for rooms whose name already says what they are. */
export const roomLabel = ({ name }: Room): string => (/^(الغرفة|صالة) /.test(name) ? name : `غرفة ${name}`);

/** Folds Arabic spelling variants so «الامارات» finds «الإمارات». */
export function foldArabic(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}
