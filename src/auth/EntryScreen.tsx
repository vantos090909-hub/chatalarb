import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronDown, Clock, LogIn, UserPlus, VenetianMask } from 'lucide-react';
import { FRESH_LEVEL, FRESH_SECONDS, GUEST_HOURS, NAME_MAX } from '../../shared/rules';
import type { Gender } from '../../shared/types';
import { banText, errorText, type GuestDetails } from '../lib/api';
import { useApp, useEntryLook } from '../lib/site';
import { Backdrop } from '../ui/Backdrop';
import { CountrySelect } from '../ui/CountrySelect';
import { GenderSelect } from '../ui/GenderSelect';
import { InstallButton } from '../ui/InstallButton';
import { Khatam } from '../ui/LevelStar';
import { AuthForm, type AuthView } from './AuthForm';
import { FIELD, LABEL, LINK, PRIMARY } from './styles';

export type EntryOption = 'guest' | 'member' | 'signUp';

const OPTIONS: { id: EntryOption; title: string; hint: string; icon: typeof LogIn }[] = [
  { id: 'guest', title: 'دخول كزائر', hint: 'ادخل الدردشة الآن بلا حساب', icon: VenetianMask },
  { id: 'member', title: 'دخول الأعضاء', hint: 'ببريدك وكلمة المرور', icon: LogIn },
  { id: 'signUp', title: 'إنشاء حساب جديد', hint: 'سجّل ببريدك وابدأ من المستوى 5', icon: UserPlus },
];

interface Props {
  initialOption: EntryOption | null;
  initialError?: string | null;
  onGuest: (details: GuestDetails) => Promise<void>;
}

export function EntryScreen({ initialOption, initialError = null, onGuest }: Props) {
  const [open, setOpen] = useState<EntryOption | null>(initialOption);
  const [memberView, setMemberView] = useState<AuthView>('signIn');

  return (
    <Shell>
      <ul className="space-y-3">
        {OPTIONS.map(({ id, title, hint, icon: Icon }, index) => {
          const expanded = open === id;
          return (
            <li
              key={id}
              style={{ animationDelay: `${index * 70}ms` }}
              className={`animate-rise overflow-hidden rounded-2xl border bg-panel transition-colors ${
                expanded ? 'border-teal/60' : 'border-line hover:border-gold/50'
              }`}
            >
              <h2>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`entry-${id}`}
                  onClick={() => {
                    setOpen(expanded ? null : id);
                    setMemberView('signIn');
                  }}
                  className="flex w-full items-center gap-4 px-4 py-4 text-start focus-visible:-outline-offset-4"
                >
                  <span
                    className={`grid size-11 shrink-0 place-items-center rounded-xl ${
                      expanded ? 'bg-teal text-night' : 'bg-raise text-gold'
                    }`}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="flex-1">
                    <span className="block text-lg font-bold">{title}</span>
                    <span className="block text-sm text-soft">{hint}</span>
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`size-5 shrink-0 text-dim transition-transform ${expanded ? 'rotate-180' : ''}`}
                  />
                </button>
              </h2>
              <div id={`entry-${id}`} hidden={!expanded} className="px-4 pb-5 pt-2">
                {expanded && id === 'guest' && <GuestForm onGuest={onGuest} />}
                {expanded && id === 'member' && (
                  <AuthForm
                    view={memberView}
                    initialError={initialOption === 'member' ? initialError : null}
                    onViewChange={setMemberView}
                  />
                )}
                {expanded && id === 'signUp' && <AuthForm view="signUp" onViewChange={() => setOpen('member')} />}
              </div>
            </li>
          );
        })}
      </ul>
      <InstallButton className="mt-4" />
    </Shell>
  );
}

function GuestForm({ onGuest }: { onGuest: (details: GuestDetails) => Promise<void> }) {
  const [name, setName] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const [gender, setGender] = useState<Gender>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onGuest({ name: name.trim(), country, gender });
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className={LABEL}>
        الاسم في الدردشة (اختياري)
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} className={FIELD} />
      </label>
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
      <p className="flex gap-2.5 rounded-lg border border-gold/40 bg-gold-deep/40 px-3 py-2.5 text-sm leading-relaxed">
        <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-gold" />
        اسم الزائر مؤقت: يُحذف مع رسائله بعد {GUEST_HOURS / 24} أيام من آخر زيارة. حسابات الأعضاء محفوظة دائماً.
      </p>
      {error && (
        <p role="alert" className="rounded-lg border border-rose/40 bg-rose/10 px-3 py-2 text-sm text-rose">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={PRIMARY}>
        {busy ? 'لحظة…' : 'دخول الدردشة'}
      </button>
    </form>
  );
}

const CARD = 'space-y-4 rounded-2xl border border-line bg-panel p-5';

export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  return (
    <Shell>
      <div className={CARD}>
        <h2 className="text-lg font-bold">كلمة مرور جديدة</h2>
        <AuthForm view="newPassword" onPasswordSaved={onDone} />
        <button type="button" className={`${LINK} text-sm`} onClick={onDone}>
          المتابعة دون تغييرها
        </button>
      </div>
    </Shell>
  );
}

export function LoadingScreen() {
  return (
    <Shell>
      <p role="status" className="py-4 text-soft">
        جارٍ فتح الدردشة…
      </p>
    </Shell>
  );
}

const TURN = 2 * Math.PI * 46;

/** A short wait before the chat opens, with the time left. The chat is already loading behind it. */
export function FreshScreen({ endsAt, onEnter, onSignOut }: { endsAt: number; onEnter: () => void; onSignOut: () => void }) {
  const [now, setNow] = useState(Date.now);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (left === 0) onEnter();
  }, [left, onEnter]);

  return (
    <Shell>
      <section aria-labelledby="fresh-title" className={`${CARD} text-center`}>
        <h2 id="fresh-title" className="text-lg font-bold">نعتذر منك، لحظات وتدخل</h2>
        <p role="timer" aria-label={`باقي ${left} ثانية`} className="relative mx-auto grid size-32 place-items-center">
          <svg viewBox="0 0 100 100" fill="none" strokeWidth="4" aria-hidden="true" className="absolute inset-0 -rotate-90">
            <circle cx="50" cy="50" r="46" className="stroke-line" />
            <circle
              cx="50"
              cy="50"
              r="46"
              strokeLinecap="round"
              strokeDasharray={TURN}
              strokeDashoffset={TURN * (1 - left / FRESH_SECONDS)}
              className="stroke-gold transition-[stroke-dashoffset] duration-300"
            />
          </svg>
          <span className="text-5xl font-bold tabular-nums text-gold">{left}</span>
        </p>
        <p className="leading-relaxed text-soft">
          نجهّز لك الشات من جديد. تدخل تلقائياً عند انتهاء العدّاد. من المستوى {FRESH_LEVEL + 1} يكون الدخول فورياً.
        </p>
        <button type="button" onClick={onSignOut} className={`${LINK} text-sm`}>
          خروج
        </button>
      </section>
    </Shell>
  );
}

export function LoadFailedScreen({ onRetry, onSignOut }: { onRetry: () => void; onSignOut: () => void }) {
  return (
    <Shell>
      <div className={CARD}>
        <p role="alert">تعذّر فتح الدردشة. تحقق من الإنترنت ثم أعد المحاولة.</p>
        <button type="button" onClick={onRetry} className={PRIMARY}>
          إعادة المحاولة
        </button>
        <button type="button" onClick={onSignOut} className={`${LINK} text-sm`}>
          خروج
        </button>
      </div>
    </Shell>
  );
}

export function BannedScreen({ until, onSignOut }: { until: string | null; onSignOut: () => void }) {
  return (
    <Shell>
      <div className={CARD}>
        <p role="alert" className="leading-relaxed">{banText(until)}</p>
        <button type="button" onClick={onSignOut} className={`${LINK} text-sm`}>
          خروج
        </button>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const look = useEntryLook();
  const { name } = useApp();
  useEffect(() => {
    document.title = name;
  }, [name]);

  return (
    <main className="lattice relative min-h-dvh overflow-clip px-5 py-10 md:grid md:grid-cols-[1fr_27rem] md:items-start md:gap-12 md:px-[7vw] md:pt-[15vh]">
      <Backdrop look={look} />
      <Khatam className="pointer-events-none absolute -end-24 -top-28 -z-10 size-72 text-gold/25 md:-bottom-[22vh] md:-start-[10vw] md:end-auto md:top-auto md:size-[78vh] md:text-gold/20" />
      <header className="mb-8 md:mb-0">
        <h1 className="font-kufi text-6xl leading-tight text-gold [overflow-wrap:anywhere] md:text-[7.5rem] md:leading-[1.15]">{name}</h1>
        <p className="mt-2 max-w-md text-base leading-relaxed text-soft md:mt-6 md:text-xl">
          غرفة لكل بلد عربي، وغرف للموسيقى والألعاب، ورسائل خاصة مع أصدقائك.
        </p>
      </header>
      <div>{children}</div>
    </main>
  );
}
