const MESSAGES: Record<string, string> = {
  invalid_credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  email_not_confirmed: 'لم تؤكّد بريدك بعد. افتح رابط التأكيد في رسالتنا ثم سجّل الدخول.',
  user_already_exists: 'هذا البريد مسجّل من قبل. سجّل الدخول بدلاً من ذلك.',
  email_exists: 'هذا البريد مسجّل من قبل. سجّل الدخول بدلاً من ذلك.',
  weak_password: 'كلمة المرور ضعيفة. اختر كلمة أطول تجمع حروفاً وأرقاماً.',
  same_password: 'كلمة المرور الجديدة مطابقة للقديمة. اختر كلمة مختلفة.',
  email_address_invalid: 'تعذّر قبول هذا البريد. تأكد من كتابته أو استخدم بريداً آخر.',
  email_address_not_authorized: 'لا يستطيع الموقع إرسال رسائل إلى هذا البريد حالياً. تواصل مع إدارة الموقع.',
  over_email_send_rate_limit: 'أُرسلت رسائل كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مجدداً.',
  over_request_rate_limit: 'محاولات كثيرة خلال وقت قصير. انتظر بضع دقائق ثم حاول مجدداً.',
  signup_disabled: 'التسجيل مغلق حالياً.',
  email_provider_disabled: 'التسجيل بالبريد الإلكتروني مغلق حالياً.',
  user_banned: 'هذا الحساب موقوف. تواصل مع إدارة الموقع.',
  otp_expired: 'انتهت صلاحية الرابط أو استُخدم من قبل. اطلب رابطاً جديداً.',
  access_denied: 'لم يكتمل الدخول عبر جوجل. حاول مجدداً.',
  provider_disabled: 'الدخول عبر جوجل غير مفعّل بعد. استخدم البريد الإلكتروني.',
  session_expired: 'انتهت الجلسة. سجّل الدخول مجدداً.',
};

export const NOT_CONFIGURED = 'تسجيل الدخول غير متاح حالياً. يمكنك المتابعة كزائر.';

export function messageForCode(code: string): string {
  return MESSAGES[code] ?? 'تعذّر إكمال العملية. حاول مجدداً.';
}

export function authErrorMessage(error: unknown): string {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (code) return messageForCode(code);
  if (name === 'AuthRetryableFetchError' || error instanceof TypeError) {
    return 'تعذّر الاتصال بخدمة الدخول. تحقق من الإنترنت ثم حاول مجدداً.';
  }
  return messageForCode('');
}
