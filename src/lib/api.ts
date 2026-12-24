import type { Gender } from '../../shared/types';
import { untilText } from './dates';
import { supabase } from './supabase';

type Identity = { kind: 'guest'; token: string } | { kind: 'member' };

let identity: Identity = { kind: 'member' };
export const actAs = (next: Identity) => {
  identity = next;
};

export class ApiError extends Error {
  constructor(
    readonly code: string,
    /** When a ban ends; null is never. */
    readonly until: string | null = null,
    /** The owner's own message for guests, and the level a refused file needs. */
    readonly detail: { text?: string; level?: number } = {}
  ) {
    super(code);
  }
}

const MESSAGES: Record<string, string> = {
  offline: 'تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.',
  name_taken: 'هذا الاسم مستخدم. اختر اسماً آخر.',
  bad_name: 'اكتب اسماً فيه حروف أو أرقام.',
  level_required: 'هذه الميزة تُفتح عند المستوى 10، وللعضو المميز والألقاب والمشرفين.',
  vip_only: 'هذه الغرفة للأعضاء المميزين والألقاب الملكية والإدارة فقط.',
  room_gone: 'حُذفت هذه الغرفة.',
  bad_room_name: 'اكتب اسماً للغرفة فيه حروف.',
  room_name_taken: 'توجد غرفة بهذا الاسم.',
  main_room: 'الغرفة العامة هي مدخل الجميع: لا تُحذف ولا تُقصر على المميزين ولا تُقفل بكلمة سر.',
  too_many_rooms: 'وصل عدد الغرف إلى الحد الأقصى.',
  news_limit: 'وصلت إلى حد إشعارات اليوم في غرفتك.',
  bad_ip: 'اكتب عنوان IP صحيحاً، مثل 203.0.113.7.',
  bad_level: 'اكتب مستوى بين 0 ومليون.',
  slow_down: 'أرسلت كثيراً خلال وقت قصير. انتظر قليلاً ثم أعد المحاولة.',
  banned_text: 'لم تُرسل: في النص كلمة أو رابط محظور. عدّله ثم أعد الإرسال.',
  bad_station: 'اكتب اسم القناة ورابط بث يبدأ بـ https://.',
  too_long: 'النص أطول من الحد المسموح.',
  file_type: 'نوع الملف غير مدعوم.',
  too_big_image: 'الصورة أكبر من 6 ميغابايت.',
  too_big_video: 'الفيديو أكبر من 16 ميغابايت.',
  too_big_audio: 'الملف الصوتي أكبر من 10 ميغابايت.',
  guest_receive: 'هذا الزائر لا يستقبل الصور والفيديو. الصوت والكتابة فقط.',
  guests_closed: 'دخول الزوار متوقف الآن. أنشئ حساباً لتدخل.',
  feature_off: 'أوقف المالك هذه الميزة الآن.',
  write_off: 'الكتابة في الغرف متوقفة لرتبتك الآن.',
  private_off: 'الكتابة في الخاص متوقفة لرتبتك الآن.',
  media_off: 'إرسال هذا النوع من الملفات متوقف الآن.',
  links_off: 'إرسال الروابط متوقف لرتبتك الآن.',
  rename_off: 'تغيير الاسم متوقف الآن.',
  room_part_off: 'لا يسمح لك المالك بتغيير هذا في غرفتك الآن.',
  password_needed: 'هذه الغرفة مقفلة بكلمة سر.',
  password_wrong: 'كلمة السر غير صحيحة.',
  password_wait: 'محاولات كثيرة. انتظر عشر دقائق ثم حاول مجدداً.',
  short_password: 'اكتب كلمة سر من 4 أحرف على الأقل.',
  no_ip: 'لا عنوان IP مسجل لهذا الشخص بعد.',
  own_ip: 'هذا عنوانك أنت أيضاً، فحظره يخرجك من الشات.',
  voice_off: 'التحدث في البث متوقف لك هنا الآن. يمكنك الاستماع.',
  voice_full: 'عدد المتحدثين مكتمل الآن. استمع حتى يفرغ مكان.',
  voice_crowded: 'البث ممتلئ الآن. حاول بعد قليل.',
  voice_moved: 'دخلت البث من نافذة أو جهاز آخر.',
  room_locked: 'الغرفة مقفلة: للقراءة فقط الآن.',
  bot_link: 'منع Superbot رسالتك: فيها رابط دعوة أو رابط مختصر أو روابط كثيرة.',
  bot_repeat: 'منع Superbot رسالتك لأنها مكررة. اكتب شيئاً مختلفاً.',
  bot_muted: 'كتمك Superbot في هذه الغرفة 10 دقائق بسبب تكرار الروابط أو الرسائل المزعجة.',
  story_gone: 'انتهى هذا الستوري أو حُذف، أو لم تعودا صديقين.',
  already_opened: 'فُتح هذا الملف مرة واحدة وحُذف.',
  owner_untouchable: 'حساب المالك لا يعدّله أحد.',
  points_cap: 'الأدمن يزيد النقاط فقط، وحتى المستوى 20.',
  title_guest: 'الألقاب الملكية للأعضاء. غيّر رتبة الزائر أولاً.',
  guest_plain_name: 'اسم الزائر حروف وأرقام فقط، بلا زخرفة. سجّل حساباً لتزيين اسمك.',
  guest_style: 'ألوان الاسم والكتابة للأعضاء. أنشئ حساباً لاستخدامها.',
  room_media_level: 'لم يبلغ مستواك حد إرسال الوسائط في الغرف.',
  song_role: 'أغنية الملف للعضو المميز والألقاب والمشرفين والمالك فقط.',
  owner_only: 'هذا الإجراء للمالك فقط.',
  not_your_room: 'لا تملك صلاحية التحكم في هذه الغرفة.',
  protected: 'رتبة هذا الشخص لا تسمح لك بهذا الإجراء.',
  kicked: 'طُردت من هذه الغرفة مؤقتاً.',
  muted: 'أنت مكتوم في هذه الغرفة الآن.',
  cannot_gift: 'لا يمكنك منح نقاط لهذا الشخص هنا.',
  daily_limit: 'يتجاوز هذا ما بقي من حدك اليومي.',
  not_in_room: 'هذا العضو ليس في الغرفة الآن.',
  room_rented: 'هذه الغرفة مؤجرة لعضو آخر. أنهِ تأجيره أولاً.',
  cannot_rent: 'لا يمكن تأجير غرفة لهذا الشخص.',
  bad_date: 'اختر تاريخاً قادماً خلال خمس سنوات.',
  bad_term: 'اكتب كلمة أو رابطاً فيه حروف.',
  too_many_terms: 'وصلت القائمة إلى حدها الأقصى.',
  name_banned: 'في هذا الاسم كلمة محظورة. اختر اسماً آخر.',
  nothing_to_report: 'لا رسائل من هذا الشخص هنا لإرسالها مع البلاغ.',
  already_reported: 'أرسلت بلاغاً عن هذا الشخص، وهو قيد المراجعة.',
  media_disabled: 'الوسائط معطّلة في هذه المحادثة.',
  private_unavailable: 'هذا الشخص لا يستقبل رسائل خاصة الآن.',
  private_closedByMe: 'الخاص مغلق عندك. افتحه لترسل.',
  private_ignoredByMe: 'ألغِ تجاهل هذا الشخص لتراسله.',
  account_required: 'هذه الميزة للأعضاء. أنشئ حساباً لاستخدامها.',
  cannot_befriend: 'لا يمكن إرسال طلب صداقة إلى هذا الشخص.',
  staff_only: 'لا تسمح رتبتك بهذا الإجراء.',
  bad_points: 'اكتب عدداً صحيحاً بين 1 و1000.',
  not_found: 'لم يعد هذا موجوداً.',
  members_unavailable: 'خدمة الأعضاء لا تستجيب الآن. أعد المحاولة بعد قليل.',
  session_expired: 'انتهت الجلسة. سجّل الدخول مجدداً.',
  guest_expired: 'انتهت جلسة الزائر. ادخل من جديد.',
  mic_denied: 'لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح.',
};

export const banText = (until: string | null) => (until ? `أوقف المالك دخولك حتى ${untilText(until)}.` : 'أوقف المالك دخولك نهائياً.');

export const errorText = (error: unknown): string =>
  error instanceof ApiError && error.code === 'banned'
    ? banText(error.until)
    : error instanceof ApiError && error.detail.text
    ? error.detail.text
    : error instanceof ApiError && error.detail.level
    ? `الوسائط في الغرف من المستوى ${error.detail.level}، وللعضو المميز والألقاب والإدارة.`
    : MESSAGES[error instanceof ApiError ? error.code : ''] ?? 'تعذّر إكمال العملية. أعد المحاولة.';

async function authHeaders(): Promise<Record<string, string>> {
  if (identity.kind === 'guest') return { 'X-Guest-Token': identity.token };
  const { data } = (await supabase?.auth.getSession()) ?? { data: null };
  if (!data?.session) throw new ApiError('session_expired');
  return { Authorization: `Bearer ${data.session.access_token}` };
}

async function request(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError('offline');
  }
  if (response.ok) return response;
  if (response.status === 429) throw new ApiError('slow_down');
  const body = await response.json().catch(() => null);
  throw new ApiError(typeof body?.error === 'string' ? body.error : 'server_error', body?.until ?? null, { text: body?.text, level: body?.level });
}

export async function get<T>(path: string): Promise<T> {
  return (await request(`/api/chat/${path}`, { headers: await authHeaders() })).json();
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const headers = { ...(await authHeaders()), 'Content-Type': 'application/json' };
  return (await request(`/api/chat/${path}`, { method: 'POST', headers, body: JSON.stringify(body) })).json();
}

export async function putBytes(path: string, body: Blob): Promise<void> {
  const headers = { ...(await authHeaders()), 'Content-Type': 'application/octet-stream' };
  await request(`/api/chat/${path}`, { method: 'PUT', headers, body });
}

export async function getFile(mediaId: string): Promise<Blob> {
  const response = await request(`/api/chat/media/${mediaId}`, { headers: await authHeaders() });
  return response.blob();
}

/** The one reading of a view-once file. The server deletes it as it answers. */
export async function openOnce(messageId: string): Promise<Blob> {
  const headers = { ...(await authHeaders()), 'Content-Type': 'application/json' };
  return (await request('/api/chat/messages/open', { method: 'POST', headers, body: JSON.stringify({ id: messageId }) })).blob();
}

export interface GuestDetails {
  name: string;
  country: string | null;
  gender: Gender;
}

export async function enterAsGuest(details: GuestDetails): Promise<{ token: string; name: string }> {
  const response = await request('/api/guest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(details),
  });
  return response.json();
}
