import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AuthForm, type AuthView } from './AuthForm';
import { FIELD, LABEL, LINK, PRIMARY } from './styles';

export type EntryOption = 'guest' | 'member' | 'signUp';

const OPTIONS: { id: EntryOption; title: string; hint: string }[] = [
  { id: 'guest', title: 'دخول كزائر', hint: 'ادخل الدردشة الآن بلا حساب' },
  { id: 'member', title: 'دخول الأعضاء', hint: 'ببريدك وكلمة المرور' },
  { id: 'signUp', title: 'إنشاء حساب جديد', hint: 'سجّل ببريدك ثم أكّده' },
];

interface Props {
  initialOption: EntryOption | null;
  initialError?: string | null;
  onGuest: (name: string) => void;
}

export function EntryScreen({ initialOption, initialError = null, onGuest }: Props) {
  const [open, setOpen] = useState<EntryOption | null>(initialOption);
  const [memberView, setMemberView] = useState<AuthView>('signIn');

  return (
    <Shell>
      <ul className="divide-y divide-slate-700 overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
        {OPTIONS.map(({ id, title, hint }) => {
          const expanded = open === id;
          return (
            <li key={id}>
              <h2>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={`entry-${id}`}
                  onClick={() => {
                    setOpen(expanded ? null : id);
                    setMemberView('signIn');
                  }}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-right hover:bg-slate-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-400"
                >
                  <span>
                    <span className={`block text-lg font-bold ${expanded ? 'text-sky-300' : 'text-slate-50'}`}>
                      {title}
                    </span>
                    <span className="block text-sm text-slate-400">{hint}</span>
                  </span>
                  <svg
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                    className={`size-5 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${
                      expanded ? 'rotate-180' : ''
                    }`}
                  >
                    <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </h2>
              <div id={`entry-${id}`} hidden={!expanded} className="px-5 pb-5 pt-3">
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
    </Shell>
  );
}

function GuestForm({ onGuest }: { onGuest: (name: string) => void }) {
  const [name, setName] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    onGuest(name.trim() || 'زائر');
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className={LABEL}>
        الاسم في الدردشة (اختياري)
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} className={FIELD} />
      </label>
      <button type="submit" className={PRIMARY}>
        دخول الدردشة
      </button>
    </form>
  );
}

export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  return (
    <Shell>
      <div className="space-y-4 rounded-lg border border-slate-700 bg-slate-900 p-5">
        <h2 className="text-lg font-bold text-slate-50">كلمة مرور جديدة</h2>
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
      <p role="status" className="py-4 text-slate-300">
        جارٍ تحميل حسابك…
      </p>
    </Shell>
  );
}

export function LoadFailedScreen({ onRetry, onSignOut }: { onRetry: () => void; onSignOut: () => void }) {
  return (
    <Shell>
      <div className="space-y-4 rounded-lg border border-slate-700 bg-slate-900 p-5">
        <p role="alert" className="text-slate-200">
          تعذّر تحميل حسابك. تحقق من الإنترنت ثم أعد المحاولة.
        </p>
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

function Shell({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.title = 'شات العرب';
  }, []);

  return (
    <main
      dir="rtl"
      className="min-h-screen bg-[#090d16] px-4 py-10 text-slate-200 md:grid md:grid-cols-[1fr_26rem] md:items-start md:gap-16 md:px-[8vw] md:pt-[16vh]"
    >
      <header className="mb-8 md:mb-0">
        <h1 className="text-4xl font-bold text-sky-400 md:text-7xl">شات العرب</h1>
        <p className="mt-3 text-base text-slate-300 md:mt-6 md:text-xl">غرف دردشة عربية. اختر طريقة دخولك.</p>
      </header>
      <div>{children}</div>
    </main>
  );
}
