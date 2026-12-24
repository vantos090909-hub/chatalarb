import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { can } from '../../shared/permissions';
import type { Ban, Me, Person } from '../../shared/types';
import { post } from '../lib/api';
import { momentText } from '../lib/dates';
import { useData } from '../lib/useData';
import { ErrorLine, useAction } from '../ui/Dialog';
import { Name } from '../ui/PersonName';
import { banEnd, BanPeriod, BanReason } from './PersonControls';
import { EmptyNote } from './PersonRow';

/** Banned addresses and banned accounts, each with a button to let them back, and a form to ban an address. */
export function Bans({ me, onProfile, paused }: { me: Me; onProfile: (person: Person) => void; paused: boolean }) {
  const { data, error, load } = useData<{ bans: Ban[] }>('bans', paused, 30_000);
  const [ip, setIp] = useState('');
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState(24 * 60);
  const action = useAction();
  const act = (task: () => Promise<unknown>) =>
    action.run(async () => {
      await task();
      await load();
    });
  const addresses = data?.bans.filter((ban) => ban.ip !== null) ?? [];
  const accounts = data?.bans.filter((ban) => ban.ip === null) ?? [];
  const list = { me, busy: action.busy, onProfile, onLift: (id: string) => act(() => post(`bans/${id}/lift`, {})) };

  return (
    <section className="space-y-4 px-2">
      {can(me, 'banIp') && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void act(async () => {
              await post('bans', { ip, minutes, reason });
              setIp('');
              setReason('');
            });
          }}
          className="space-y-2"
        >
          <h3 className="text-sm font-medium text-gold">حظر IP</h3>
          <p className="text-sm leading-relaxed text-soft">
            لحظر شخص بلا كتابة عنوانه افتح ملفه أو «الأعضاء والزوار» واضغط «حظر IP». قد يتشارك جيران أو مستخدمو شبكة جوال واحدة عنواناً واحداً، فابدأ بمدة قصيرة.
          </p>
          <input dir="ltr" value={ip} required onChange={(event) => setIp(event.target.value)} placeholder="203.0.113.7" aria-label="عنوان IP" className="field" />
          <div className="grid grid-cols-[2fr_3fr] gap-2">
            <BanPeriod value={minutes} onChange={setMinutes} />
            <BanReason value={reason} onChange={setReason} />
          </div>
          <button type="submit" disabled={action.busy || !ip.trim()} className="btn btn-danger w-full">حظر IP</button>
        </form>
      )}
      <ErrorLine>{error ?? action.error}</ErrorLine>
      {!data && !error && <EmptyNote>جارٍ التحميل…</EmptyNote>}
      {data && (
        <>
          <BanList {...list} title="المحظورون بـ IP" empty="لا عنوان محظور الآن." bans={addresses} accounts={accounts} />
          <BanList {...list} title="الحسابات المحظورة" empty="لا حساب محظور الآن." bans={accounts} />
        </>
      )}
    </section>
  );
}

interface ListProps {
  me: Me;
  title: string;
  empty: string;
  bans: Ban[];
  /** To tell when lifting an address is not enough to let its person in. */
  accounts?: Ban[];
  busy: boolean;
  onProfile: (person: Person) => void;
  onLift: (id: string) => void;
}

function BanList({ me, title, empty, bans, accounts = [], busy, onProfile, onLift }: ListProps) {
  return (
    <section aria-label={title}>
      <h3 className="pb-2 text-sm font-medium text-gold">{title} ({bans.length})</h3>
      {bans.length === 0 && <p className="text-sm text-soft">{empty}</p>}
      <ul className="space-y-2">
        {bans.map(({ id, ip, name, person, reason, until, createdAt }) => (
          <li key={id} className="rounded-xl border border-line px-3 py-2">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
              <dt className="text-soft">الحساب</dt>
              <dd className="min-w-0">
                {person ? (
                  <button type="button" onClick={() => onProfile(person)} className="max-w-full font-bold underline decoration-line underline-offset-4"><Name>{person.name}</Name></button>
                ) : name ? (
                  <Name className="font-bold">{name}</Name>
                ) : (
                  'عنوان بلا حساب'
                )}
              </dd>
              {ip && (
                <>
                  <dt className="text-soft">IP</dt>
                  <dd className="min-w-0"><bdi dir="ltr" className="[overflow-wrap:anywhere]">{ip}</bdi></dd>
                </>
              )}
              <dt className="text-soft">السبب</dt>
              <dd className="min-w-0 [overflow-wrap:anywhere]">{reason || 'لم يُذكر'}</dd>
              <dt className="text-soft">المدة</dt>
              <dd>{banEnd(until)}</dd>
              <dt className="text-soft">منذ</dt>
              <dd>{momentText(createdAt)}</dd>
            </dl>
            {ip && person && accounts.some((ban) => ban.person?.id === person.id) && <p className="pt-1 text-xs text-rose">حسابه محظور أيضاً: فك حظره من القائمة التالية ليدخل.</p>}
            {can(me, ip ? 'unbanIp' : 'ban') && (
              <button type="button" disabled={busy} onClick={() => onLift(id)} className="btn btn-quiet mt-2 w-full text-sm">
                <ShieldCheck className="size-4" />
                {ip ? 'فك حظر IP' : 'فك حظر الحساب'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
