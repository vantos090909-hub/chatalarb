import type { Role } from './types.js';

/**
 * The owner's permission matrix: what guests, members, administrators and advisors may do, and which parts of
 * the chat are switched on. The server turns it into a list of abilities for each person, so both sides ask one
 * question: `can(person, 'roomImage')`.
 */

interface Permission {
  label: string;
  hint?: string;
  /** The setting until the owner changes it. */
  on: boolean;
}
const table = <K extends string>(entries: Record<K, Permission>) => entries;

export const GUEST_PERMISSIONS = table({
  audio: { label: 'إرسال صوت', on: true },
  images: { label: 'إرسال صور', on: false },
  video: { label: 'إرسال فيديو', on: false },
  roomMedia: { label: 'إرسال الوسائط في الغرف العامة', hint: 'تعمل مع مفاتيح الصوت والصور والفيديو. من دونها تصل الوسائط في الخاص فقط.', on: false },
  links: { label: 'إرسال روابط', on: false },
  friends: { label: 'إظهار الأصدقاء', hint: 'يرى الزائر قوائم أصدقاء الأعضاء.', on: true },
  receiveImages: { label: 'استقبال الصور الخاصة', hint: 'الصور والفيديو في الخاص.', on: false },
  writePrivate: { label: 'الكتابة في الخاص', on: true },
  writeRoom: { label: 'الكتابة في العام', on: true },
  autoClean: { label: 'التنظيف التلقائي (3 أيام)', hint: 'يُحذف الزائر ورسائله ووسائطه بعد ثلاثة أيام من غيابه.', on: true },
  message: { label: 'رسالة المنع', hint: 'تظهر من النظام الآلي حين يُمنع الزائر من شيء.', on: true },
});

export const MEMBER_PERMISSIONS = table({
  colors: { label: 'الألوان المميزة', on: true },
  diamonds: { label: 'الألماسات', hint: 'ألماسة بجانب الاسم من المستوى 20.', on: true },
  royalTitles: { label: 'الألقاب الملكية 3D', on: true },
  goldNames: { label: 'الأسماء الذهبية', hint: 'للعضو المميز.', on: true },
  crown: { label: 'التاج', hint: 'فوق اسم صاحب اللقب الملكي.', on: true },
  rename: { label: 'تغيير الاسم (10+ مع خصم لاحق)', hint: 'من المستوى 10، ويُخصم مستوى واحد بعد التغيير.', on: true },
  mediaLevel: { label: 'حد الصور والفيديو (5+)', hint: 'أقل مستوى لإرسال الوسائط في الغرف. عند الإيقاف لا يلزم مستوى.', on: true },
  audio: { label: 'الصوت', on: true },
  images: { label: 'الصور', on: true },
  video: { label: 'الفيديو', on: true },
  writePrivate: { label: 'الكتابة في الخاص', on: true },
  writeRoom: { label: 'الكتابة في العام', on: true },
  links: { label: 'إرسال روابط', hint: 'يبقى Superbot يمنع الروابط المزعجة.', on: true },
  comment: { label: 'التعليق على ستوريات الأصدقاء', on: true },
});

export const ADMIN_PERMISSIONS = table({
  links: { label: 'إدارة الروابط', hint: 'قائمة الروابط والكلمات الممنوعة.', on: true },
  broadcast: { label: 'إرسال إشعارات عامة', on: true },
  awards: { label: 'منح التيجان والأوسمة', hint: 'لمن هم أدنى رتبة فقط، ومنهم الزوار.', on: true },
  erase: { label: 'حذف رسائل الغرف', hint: 'للأدمن والمشرف.', on: true },
  sanction: { label: 'كتم وطرد مؤقت', hint: 'للأدمن والمشرف.', on: true },
  reports: { label: 'مراجعة البلاغات', hint: 'للأدمن والمشرف.', on: true },
  points: { label: 'منح نقاط حتى المستوى 20', hint: 'زيادة فقط، ولا يُخصم شيء من رصيده.', on: true },
  // These four belong to whoever rents a room, in that room only.
  nameRoom: { label: 'تغيير اسم الغرفة', hint: 'داخل غرفته المستأجرة فقط، وحسب السماح في إعداد الغرفة.', on: false },
  colorRoom: { label: 'تغيير لون الغرفة', hint: 'داخل غرفته المستأجرة فقط، وحسب السماح في إعداد الغرفة.', on: true },
  paintRoom: { label: 'تغيير خلفية الغرفة', hint: 'داخل غرفته المستأجرة فقط، وحسب السماح في إعداد الغرفة.', on: true },
  guardRoom: { label: 'قفل الغرفة بكلمة سر', hint: 'داخل غرفته المستأجرة فقط، وحسب السماح في إعداد الغرفة.', on: false },
});

/** For the owners the first owner appointed. The first owner keeps every ability whatever is set here. */
export const OWNER_PERMISSIONS = table({
  banIp: { label: 'حظر IP', hint: 'حظر عنوان الاتصال، مؤقتاً أو دائماً.', on: true },
  unbanIp: { label: 'فك حظر IP', hint: 'إعادة السماح للعنوان بالدخول.', on: true },
});

export const ADVISOR_PERMISSIONS = table({
  site: { label: 'إدارة الراديو والنغمات وشاشة الدخول', on: false },
  links: { label: 'إدارة الروابط', on: true },
  rooms: { label: 'إدارة الغرف', hint: 'إنشاء وتعديل وقفل ومسح وحذف وتأجير.', on: false },
  broadcast: { label: 'إرسال إشعارات عامة', on: true },
  awards: { label: 'منح التيجان والأوسمة', hint: 'لمن هم أدنى رتبة فقط، ومنهم الزوار.', on: true },
  names: { label: 'تغيير أسماء الآخرين', on: false },
  roles: { label: 'تعيين الرتب والألقاب', hint: 'للرتب التي تحت المستشار فقط.', on: false },
  points: { label: 'التحكم بالنقاط والمستويات', hint: 'زيادة وخصم بلا سقف، لمن هم تحته.', on: false },
  erase: { label: 'حذف رسائل الغرف', on: true },
  ban: { label: 'حظر الحساب من الشات وفك الحظر', on: false },
  banIp: { label: 'حظر IP', on: false },
  unbanIp: { label: 'فك حظر IP', on: false },
  audit: { label: 'سجل التدقيق', on: false },
  sanction: { label: 'كتم وطرد مؤقت', on: true },
  reports: { label: 'مراجعة البلاغات', on: true },
});

export const FEATURES = table({
  guests: { label: 'دخول الزوار', on: true },
  privateChat: { label: 'المحادثات الخاصة', on: true },
  roomMedia: { label: 'الوسائط في الغرف', on: true },
  privateMedia: { label: 'الوسائط في الخاص', on: true },
  viewOnce: { label: 'العرض لمرة واحدة', on: true },
  friends: { label: 'الأصدقاء', on: true },
  stories: { label: 'الستوريات', hint: 'النشر، وحائط ستوريات الأصدقاء، والتعليق عليها.', on: true },
  songs: { label: 'أغنية الملف الشخصي', on: true },
  radio: { label: 'الراديو', on: true },
  voice: { label: 'البث الصوتي المباشر', hint: 'مربع مستقل في كل غرفة، يتحدث فيه أكثر من شخص.', on: true },
  stars: { label: 'نجوم اليوم', on: true },
  contact: { label: 'مراسلة المالك', on: true },
  fresh: { label: 'فريش 15 ثانية', hint: 'انتظار قصير عند كل فتح للشات للمستوى 20 وما دونه، ثم دخول تلقائي. لا يشمل المالك ولا الإداريين.', on: true },
  superbot: { label: 'Superbot', hint: 'يمنع الروابط المزعجة والتكرار، ويكتم من يعيدها عشر دقائق.', on: true },
});

export type GuestPermission = keyof typeof GUEST_PERMISSIONS;
export type MemberPermission = keyof typeof MEMBER_PERMISSIONS;
export type OwnerPermission = keyof typeof OWNER_PERMISSIONS;
export type AdminPermission = keyof typeof ADMIN_PERMISSIONS;
export type AdvisorPermission = keyof typeof ADVISOR_PERMISSIONS;
export type Feature = keyof typeof FEATURES;

export interface Policy {
  owners: Record<OwnerPermission, boolean>;
  guests: Record<GuestPermission, boolean>;
  members: Record<MemberPermission, boolean>;
  admins: Record<AdminPermission, boolean>;
  advisors: Record<AdvisorPermission, boolean>;
  features: Record<Feature, boolean>;
  /** What the automatic system tells a guest it stopped. */
  guestMessage: string;
  /** The level members need before they send files in rooms. */
  mediaLevel: number;
}

export const POLICY_GROUPS = {
  owners: { label: 'المالك', permissions: OWNER_PERMISSIONS },
  guests: { label: 'الزوار', permissions: GUEST_PERMISSIONS },
  members: { label: 'الأعضاء', permissions: MEMBER_PERMISSIONS },
  admins: { label: 'الأدمن', permissions: ADMIN_PERMISSIONS },
  advisors: { label: 'المستشار', permissions: ADVISOR_PERMISSIONS },
  features: { label: 'الميزات', permissions: FEATURES },
} as const;
export type PolicyGroup = keyof typeof POLICY_GROUPS;

export const GUEST_MESSAGE_MAX = 200;
export const MEDIA_LEVEL_MAX = 100;
/** Administrators raise a member's level up to here. */
export const ADMIN_POINTS_CAP = 20;
const DEFAULT_GUEST_MESSAGE = 'هذه الميزة غير مفعّلة للزوار. أنشئ حساباً مجانياً لتستخدمها.';
export const GUEST_MESSAGE_OFF = 'غير متاح للزوار.';

/** The stored choices over the defaults, dropping anything that is not a known setting. */
export function readPolicy(stored: unknown): Policy {
  const saved = (stored ?? {}) as Record<string, unknown>;
  const group = (name: PolicyGroup) => {
    const chosen = (saved[name] ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(POLICY_GROUPS[name].permissions as Record<string, Permission>).map(([key, { on }]) => [
        key,
        typeof chosen[key] === 'boolean' ? chosen[key] : on,
      ])
    );
  };
  const message = typeof saved.guestMessage === 'string' ? saved.guestMessage.trim().slice(0, GUEST_MESSAGE_MAX) : '';
  const level = Number(saved.mediaLevel);
  return {
    owners: group('owners'),
    guests: group('guests'),
    members: group('members'),
    admins: group('admins'),
    advisors: group('advisors'),
    features: group('features'),
    guestMessage: message || DEFAULT_GUEST_MESSAGE,
    mediaLevel: Number.isInteger(level) && level >= 0 && level <= MEDIA_LEVEL_MAX && saved.mediaLevel != null ? level : 5,
  } as Policy;
}

/** The parts of the policy every browser needs: how names look, what is switched on, and the message for guests. */
export interface Display {
  features: Record<Feature, boolean>;
  diamonds: boolean;
  royalTitles: boolean;
  goldNames: boolean;
  crown: boolean;
  colors: boolean;
  mediaLevel: number;
  guestMessage: string;
  /** Whether guests are deleted after three days away. */
  guestsExpire: boolean;
}

export const displayOf = ({ features, members, guests, mediaLevel, guestMessage }: Policy): Display => ({
  features,
  diamonds: members.diamonds,
  royalTitles: members.royalTitles,
  goldNames: members.goldNames,
  crown: members.crown,
  colors: members.colors,
  mediaLevel: members.mediaLevel ? mediaLevel : 0,
  guestMessage: guests.message ? guestMessage : GUEST_MESSAGE_OFF,
  guestsExpire: guests.autoClean,
});

export const ABILITIES = [
  // Taking part.
  'writeRoom', 'roomImage', 'roomAudio', 'roomVideo',
  'writePrivate', 'privateImage', 'privateAudio', 'privateVideo', 'receiveImages', 'viewOnce',
  'links', 'colors', 'rename', 'friends', 'seeFriends', 'speak', 'comment',
  // In a room they rent.
  'nameRoom', 'colorRoom', 'paintRoom', 'guardRoom',
  // Running the chat.
  'sanction', 'erase', 'reports', 'broadcast', 'terms', 'awards', 'points', 'allPoints', 'names', 'roles', 'ban', 'banIp', 'unbanIp', 'rooms', 'site', 'audit',
  // Every member's record, and what is written to the owner.
  'members', 'contacts',
  // The first owner alone: private chats, the matrix, and making another owner.
  'watch', 'policy',
] as const;
export type Ability = (typeof ABILITIES)[number];

const FOUNDER_ONLY: Ability[] = ['watch', 'policy'];

/** Everything one person may do under this policy. */
export function abilitiesOf(
  { role, privileged, points }: { role: Role; privileged: boolean; points: number },
  policy: Policy
): Ability[] {
  if (role === 'owner') return [...ABILITIES];
  if (role === 'coowner') {
    return ABILITIES.filter((ability) => {
      if (ability === 'banIp' || ability === 'unbanIp') return policy.owners[ability];
      return !FOUNDER_ONLY.includes(ability);
    });
  }

  const { features } = policy;
  const list: Ability[] = [];
  const add = (ability: Ability, on: boolean) => {
    if (on) list.push(ability);
  };

  const guest = role === 'guest';
  const { audio, images, video, writeRoom, writePrivate, links } = guest ? policy.guests : policy.members;
  const levelReached = guest
    ? policy.guests.roomMedia
    : privileged || !policy.members.mediaLevel || points >= policy.mediaLevel;
  const inRoom = features.roomMedia && levelReached;
  const inPrivate = features.privateChat && features.privateMedia;
  add('writeRoom', writeRoom);
  add('roomImage', inRoom && images);
  add('roomAudio', inRoom && audio);
  add('roomVideo', inRoom && video);
  add('writePrivate', features.privateChat && writePrivate);
  add('privateImage', inPrivate && images);
  add('privateAudio', inPrivate && audio);
  add('privateVideo', inPrivate && video);
  add('receiveImages', inPrivate && (!guest || policy.guests.receiveImages));
  add('viewOnce', features.viewOnce && inPrivate);
  add('links', links);
  add('colors', !guest && policy.members.colors);
  add('rename', !guest && policy.members.rename);
  add('friends', !guest && features.friends);
  add('comment', !guest && features.friends && features.stories && policy.members.comment);
  add('seeFriends', !guest || policy.guests.friends);
  add('speak', features.voice && audio);
  add('nameRoom', policy.admins.nameRoom);
  add('colorRoom', policy.admins.colorRoom);
  add('paintRoom', policy.admins.paintRoom);
  add('guardRoom', policy.admins.guardRoom);

  if (role === 'moderator' || role === 'admin') {
    const { admins } = policy;
    add('sanction', admins.sanction);
    add('erase', admins.erase);
    add('reports', admins.reports);
    add('broadcast', role === 'admin' && admins.broadcast);
    add('terms', role === 'admin' && admins.links);
    add('awards', role === 'admin' && admins.awards);
    add('points', role === 'admin' && admins.points);
    add('members', role === 'admin' && admins.points);
  }
  if (role === 'advisor') {
    const { advisors } = policy;
    add('sanction', advisors.sanction);
    add('erase', advisors.erase);
    add('reports', advisors.reports);
    add('broadcast', advisors.broadcast);
    add('terms', advisors.links);
    add('awards', advisors.awards);
    add('points', advisors.points);
    add('allPoints', advisors.points);
    add('names', advisors.names);
    add('roles', advisors.roles);
    add('ban', advisors.ban);
    add('banIp', advisors.banIp);
    add('unbanIp', advisors.unbanIp);
    add('rooms', advisors.rooms);
    add('site', advisors.site);
    add('audit', advisors.audit);
    const { points, names, roles, ban, banIp, unbanIp, sanction } = advisors;
    add('members', points || names || roles || ban || banIp || unbanIp || sanction);
  }
  return list;
}

export const can = (person: { can: Ability[] }, ability: Ability): boolean => person.can.includes(ability);
