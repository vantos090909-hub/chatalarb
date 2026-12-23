import type { Gender } from '../../shared/types';
import { supabase } from './supabase';

type Identity = { kind: 'guest'; token: string } | { kind: 'member' };

let identity: Identity = { kind: 'member' };
export const actAs = (next: Identity) => {
  identity = next;
};

export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export const GUEST_MEDIA =
  'عذراً، إرسال الصور والفيديو في الخاص متاح للأعضاء المسجلين فقط. سجّل حساباً رسمياً مجاناً الآن لتفعيل هذه الميزة والحصول على المستوى 5 فوراً!';

const MESSAGES: Record<string, string> = {
  offline: 'تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.',
  name_taken: 'هذا الاسم مستخدم. اختر اسماً آخر.',
  bad_name: 'اكتب اسماً فيه حروف أو أرقام.',
  level_required: 'هذه الميزة تُفتح عند المستوى 10، ولرتبة VIP والألقاب والمشرفين.',
  vip_only: 'صالة VIP لرتبة VIP والألقاب الملكية والإدارة فقط.',
  slow_down: 'أرسلت كثيراً خلال وقت قصير. انتظر قليلاً ثم أعد المحاولة.',
  banned_text: 'لم تُرسل: في النص كلمة أو رابط محظور. عدّله ثم أعد الإرسال.',
  friends_level: 'الأصدقاء للأعضاء من المستوى 5 وما فوق.',
  bad_station: 'اكتب اسم القناة ورابط بث يبدأ بـ https://.',
  too_long: 'النص أطول من الحد المسموح.',
  file_type: 'نوع الملف غير مدعوم.',
  too_big_image: 'الصورة أكبر من 6 ميغابايت.',
  too_big_video: 'الفيديو أكبر من 16 ميغابايت.',
  too_big_audio: 'الملف الصوتي أكبر من 10 ميغابايت.',
  guest_media: GUEST_MEDIA,
  guest_plain_name: 'اسم الزائر حروف وأرقام فقط، بلا زخرفة. سجّل حساباً لتزيين اسمك.',
  guest_style: 'ألوان الاسم والكتابة للأعضاء. أنشئ حساباً لاستخدامها.',
  room_media_level: 'الصور والصوت في الغرف للمستوى 20 وما فوق، ولرتبة VIP والألقاب والإدارة.',
  song_role: 'أغنية الملف لرتبة VIP والألقاب والمشرفين والمالك فقط.',
  owner_only: 'هذا الإجراء للمالك فقط.',
  not_your_room: 'لا تملك صلاحية التحكم في هذه الغرفة.',
  protected: 'لا يمكن طرد هذا الشخص أو كتمه.',
  kicked: 'طُردت من هذه الغرفة مؤقتاً.',
  muted: 'أنت مكتوم في هذه الغرفة الآن.',
  cannot_gift: 'لا يمكنك منح نقاط لهذا الشخص هنا.',
  daily_limit: 'يتجاوز هذا ما بقي من حدك اليومي.',
  not_in_room: 'هذا العضو ليس في الغرفة الآن.',
  room_rented: 'هذه الغرفة مؤجرة لعضو آخر. أنهِ تأجيره أولاً.',
  cannot_rent: 'تأجير الغرف للأعضاء المسجلين فقط.',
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

export const errorText = (error: unknown): string =>
  MESSAGES[error instanceof ApiError ? error.code : ''] ?? 'تعذّر إكمال العملية. أعد المحاولة.';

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
  throw new ApiError(typeof body?.error === 'string' ? body.error : 'server_error');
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
