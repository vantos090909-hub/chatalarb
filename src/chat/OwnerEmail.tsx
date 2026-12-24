import { useEffect, useState } from 'react';
import { authErrorMessage } from '../auth/messages';
import { supabase } from '../lib/supabase';
import { ErrorLine } from '../ui/Dialog';

/** Moves the owner's account to another address. The rank goes with the account, so nothing else changes. */
export function OwnerEmail() {
  const [current, setCurrent] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  useEffect(() => void supabase?.auth.getSession().then(({ data }) => setCurrent(data.session?.user.email ?? '')), []);

  async function submit() {
    setBusy(true);
    setError(null);
    setSent(false);
    try {
      const { error: refused } = await supabase!.auth.updateUser({ email: email.trim() }, { emailRedirectTo: `${window.location.origin}/` });
      if (refused) throw refused;
      setSent(true);
      setEmail('');
    } catch (cause) {
      setError(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-2"
    >
      <p className="text-sm leading-relaxed text-soft">
        بريدك الآن: <bdi dir="ltr" className="text-ink [overflow-wrap:anywhere]">{current}</bdi>. تبقى مالكاً برقمك واسمك ورتبتك بعد تغييره.
      </p>
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          البريد الجديد
          <input type="email" dir="ltr" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="field" />
        </label>
        <button type="submit" disabled={busy || !email.trim() || email.trim().toLowerCase() === current.toLowerCase()} className="btn btn-quiet">تغيير البريد</button>
      </div>
      {sent && <p role="status" className="text-sm text-teal">أُرسل رابط تأكيد إلى البريد الجديد، وقد يصل رابط ثانٍ إلى القديم. افتح كل رابط يصلك، وحتى ذلك الوقت ادخل ببريدك الحالي.</p>}
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}
