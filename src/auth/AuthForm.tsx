import { useEffect, useState, type FormEvent } from 'react';
import { isGoogleEnabled, supabase } from '../lib/supabase';
import { fitName } from '../../shared/rules';
import type { Gender } from '../../shared/types';
import { CountrySelect } from '../ui/CountrySelect';
import { GenderSelect } from '../ui/GenderSelect';
import { authErrorMessage, messageForCode, NOT_CONFIGURED } from './messages';
import { FIELD, LABEL, LINK, PRIMARY } from './styles';

export type AuthView = 'signIn' | 'signUp' | 'forgot' | 'newPassword';

const SUBMIT: Record<AuthView, string> = {
  signIn: 'دخول',
  signUp: 'إنشاء الحساب',
  forgot: 'إرسال رابط الاستعادة',
  newPassword: 'حفظ كلمة المرور',
};

// Supabase refuses a second confirmation email to the same address within a minute.
const RESEND_WAIT_SECONDS = 60;

const homeUrl = () => `${window.location.origin}/`;

interface Props {
  view: AuthView;
  initialError?: string | null;
  onViewChange?: (view: AuthView) => void;
  /** Called after a new password is saved. Sign-in needs no callback: the app reacts to the session. */
  onPasswordSaved?: () => void;
}

export function AuthForm({ view, initialError = null, onViewChange, onPasswordSaved }: Props) {
  const [username, setUsername] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [gender, setGender] = useState<Gender>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'form' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(supabase ? initialError : NOT_CONFIGURED);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ email: string; justSent: boolean } | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  function clearMessages() {
    setError(null);
    setNotice(null);
    setUnconfirmed(false);
  }

  function switchTo(next: AuthView) {
    setPassword('');
    clearMessages();
    if (!supabase) setError(NOT_CONFIGURED);
    onViewChange?.(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy('form');
    clearMessages();
    const address = email.trim();

    try {
      if (view === 'signIn') {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error) throw error;
      } else if (view === 'signUp') {
        const { data, error } = await supabase.auth.signUp({
          email: address,
          password,
          options: { data: { username: username.trim(), country, gender }, emailRedirectTo: homeUrl() },
        });
        if (error) throw error;
        if (!data.session) {
          setConfirming({ email: address, justSent: true });
        }
      } else if (view === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: homeUrl() });
        if (error) throw error;
        setNotice(`إن كان ${address} مسجلاً لدينا فستصلك رسالة فيها رابط الاستعادة.`);
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onPasswordSaved?.();
      }
    } catch (cause) {
      setError(authErrorMessage(cause));
      setUnconfirmed((cause as { code?: string }).code === 'email_not_confirmed');
    } finally {
      setBusy(null);
    }
  }

  async function continueWithGoogle() {
    if (!supabase || busy) return;
    setBusy('google');
    clearMessages();
    try {
      if (!(await isGoogleEnabled())) {
        setError(messageForCode('provider_disabled'));
        setBusy(null);
        return;
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: homeUrl() },
      });
      if (error) throw error;
      // The browser is leaving for Google, so the button stays busy.
    } catch (cause) {
      setError(authErrorMessage(cause));
      setBusy(null);
    }
  }

  if (confirming) {
    return (
      <ConfirmEmail
        email={confirming.email}
        justSent={confirming.justSent}
        password={password}
        onChangeEmail={() => setConfirming(null)}
        onSignIn={() => {
          setConfirming(null);
          switchTo('signIn');
        }}
      />
    );
  }

  const disabled = !supabase || busy !== null;

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-4">
        {view === 'signUp' && (
          <label className={LABEL}>
            الاسم في الدردشة
            <input
              value={username}
              onChange={(e) => setUsername(fitName(e.target.value))}
              required
              pattern=".*\S.*"
              title="اكتب اسماً يظهر في الدردشة"
              autoComplete="nickname"
              className={FIELD}
            />
          </label>
        )}
        {view === 'signUp' && (
          <div className="grid grid-cols-2 gap-3">
            <label className={LABEL}>
              البلد (اختياري)
              <CountrySelect value={country} onChange={setCountry} />
            </label>
            <label className={LABEL}>
              الجنس (اختياري)
              <GenderSelect value={gender} onChange={setGender} />
            </label>
          </div>
        )}
        {view !== 'newPassword' && (
          <label className={LABEL}>
            البريد الإلكتروني
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className={FIELD}
            />
          </label>
        )}
        {view !== 'forgot' && (
          <label className={LABEL}>
            {view === 'signIn' ? 'كلمة المرور' : 'كلمة المرور (8 أحرف على الأقل)'}
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={view === 'signIn' ? undefined : 8}
              autoComplete={view === 'signIn' ? 'current-password' : 'new-password'}
              className={FIELD}
            />
          </label>
        )}

        {error && <ErrorMessage>{error}</ErrorMessage>}
        {unconfirmed && (
          <button
            type="button"
            className={`${LINK} text-sm`}
            onClick={() => {
              clearMessages();
              setConfirming({ email: email.trim(), justSent: false });
            }}
          >
            لم تصلك رسالة التأكيد؟
          </button>
        )}
        {notice && <Notice>{notice}</Notice>}

        <button type="submit" disabled={disabled} className={PRIMARY}>
          {busy === 'form' ? 'لحظة…' : SUBMIT[view]}
        </button>
      </form>

      {(view === 'signIn' || view === 'signUp') && (
        <button
          type="button"
          onClick={continueWithGoogle}
          disabled={disabled}
          className="btn w-full bg-[#f5f7f6] !font-medium text-[#1f2b2e] hover:bg-white"
        >
          <GoogleLogo />
          {busy === 'google' ? 'جارٍ التحويل إلى جوجل…' : 'المتابعة بحساب جوجل'}
        </button>
      )}

      {view === 'signIn' && (
        <button type="button" className={`${LINK} text-sm`} onClick={() => switchTo('forgot')}>
          نسيت كلمة المرور؟
        </button>
      )}
      {view === 'forgot' && (
        <button type="button" className={`${LINK} text-sm`} onClick={() => switchTo('signIn')}>
          العودة إلى دخول الأعضاء
        </button>
      )}
    </div>
  );
}

interface ConfirmEmailProps {
  email: string;
  justSent: boolean;
  /** What was just typed in the form, to enter with once the address is confirmed. */
  password: string;
  onChangeEmail: () => void;
  onSignIn: () => void;
}

function ConfirmEmail({ email, justSent, password, onChangeEmail, onSignIn }: ConfirmEmailProps) {
  const [wait, setWait] = useState(justSent ? RESEND_WAIT_SECONDS : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    if (!supabase || busy) return;
    setBusy(true);
    setError(null);
    setResent(false);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: homeUrl() },
    });
    setBusy(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    setResent(true);
    setWait(RESEND_WAIT_SECONDS);
  }

  /** The link may open in another browser or app. This one can still enter as soon as the address is confirmed. */
  async function enter() {
    if (!supabase || busy || entering) return;
    setEntering(true);
    setError(null);
    setResent(false);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setEntering(false);
    if (error) setError(authErrorMessage(error));
  }

  return (
    <div className="space-y-4">
      <div role="status" className="space-y-2">
        <p className="text-lg font-bold text-ink">أكّد بريدك الإلكتروني</p>
        <p className="text-sm leading-relaxed text-soft">
          {justSent ? 'افتح رابط التأكيد المرسل إلى' : 'اطلب رابط تأكيد جديداً إلى'}{' '}
          <bdi className="font-medium text-ink [overflow-wrap:anywhere]">{email}</bdi>، ثم ارجع إلى هنا واضغط
          «أكّدت بريدي».
        </p>
        {justSent && (
          <p className="text-sm leading-relaxed text-dim">
            لم تجده؟ ابحث في الرسائل غير المرغوبة. وإن كان لديك حساب بهذا البريد فادخل من «دخول الأعضاء».
          </p>
        )}
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {resent && <Notice>أرسلنا رابطاً جديداً.</Notice>}
      <button type="button" onClick={enter} disabled={busy || entering} className={PRIMARY}>
        {entering ? 'لحظة…' : 'أكّدت بريدي، أدخلني'}
      </button>
      <button type="button" onClick={resend} disabled={busy || wait > 0} className="btn btn-quiet w-full">
        {busy ? 'لحظة…' : wait > 0 ? `إعادة الإرسال بعد ${wait} ثانية` : 'إرسال رابط التأكيد'}
      </button>
      <div className="flex flex-wrap justify-between gap-3 text-sm">
        <button type="button" className={LINK} onClick={onChangeEmail}>
          تغيير البريد
        </button>
        <button type="button" className={LINK} onClick={onSignIn}>
          دخول الأعضاء
        </button>
      </div>
    </div>
  );
}

function ErrorMessage({ children }: { children: string }) {
  return (
    <p role="alert" className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-sm text-rose">
      {children}
    </p>
  );
}

function Notice({ children }: { children: string }) {
  return (
    <p
      role="status"
      className="rounded-lg border border-teal/40 bg-teal/10 px-3 py-2 text-sm text-ink break-words"
    >
      {children}
    </p>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
