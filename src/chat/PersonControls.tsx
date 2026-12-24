import { useState } from 'react';
import { Ban as BanIcon, ShieldCheck, UserX } from 'lucide-react';
import { can } from '../../shared/permissions';
import { BAN_MINUTES, canBan, canBanIp, canChangePoints, canRenameOthers, fitName, pointsCap, REASON_MAX } from '../../shared/rules';
import type { Access, Me, Person } from '../../shared/types';
import { post } from '../lib/api';
import { untilText } from '../lib/dates';
import { ErrorLine, useAction } from '../ui/Dialog';

interface Props {
  person: Person;
  onChanged: () => Promise<void> | void;
}

/** Quick changes to anyone, guests included: the name and the level. */
export function NameAndLevel({ me, person, onChanged }: Props & { me: Me }) {
  const [name, setName] = useState(person.name);
  const [level, setLevel] = useState(String(person.points));
  // Saving one field reloads the person. Only the field that changed is refilled, so the other keeps what was typed.
  const [shown, setShown] = useState(person);
  if (shown !== person) {
    setShown(person);
    if (shown.name !== person.name) setName(person.name);
    if (shown.points !== person.points) setLevel(String(person.points));
  }
  const { busy, error, run } = useAction();
  const save = (path: string, body: unknown) =>
    run(async () => {
      await post(`people/${person.id}/${path}`, body);
      await onChanged();
    });
  const names = canRenameOthers(me, person);
  const levels = canChangePoints(me, person);
  if (!names && !levels) return null;
  return (
    <div className="space-y-2 py-3">
      {names && <form
        onSubmit={(event) => {
          event.preventDefault();
          void save('name', { name });
        }}
        className="flex items-end gap-2"
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          الاسم، بلا شرط مستوى ولا خصم
          <input value={name} required onChange={(event) => setName(fitName(event.target.value))} className="field" />
        </label>
        <button type="submit" disabled={busy || !name.trim() || name.trim() === person.name} className="btn btn-quiet">حفظ الاسم</button>
      </form>}
      {levels && <form
        onSubmit={(event) => {
          event.preventDefault();
          void save('points', { to: Number(level) });
        }}
        className="flex items-end gap-2"
      >
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          المستوى والنقاط
          <input type="number" inputMode="numeric" min={can(me, 'allPoints') ? 0 : person.points} max={pointsCap(me)} required value={level} onChange={(event) => setLevel(event.target.value)} className="field" />
        </label>
        <button type="submit" disabled={busy || level === '' || Number(level) === person.points} className="btn btn-quiet">ضبط المستوى</button>
      </form>}
      {levels && person.role === 'guest' && <p className="text-xs text-soft">يظهر المستوى للجميع، لكن مزايا المستويين 10 و20 تعمل للأعضاء المسجلين فقط.</p>}
      <ErrorLine>{error}</ErrorLine>
    </div>
  );
}

/** What a ban lasts for, in words. */
export const banEnd = (until: string | null) => (until ? `مؤقت، ينتهي ${untilText(until)}` : 'دائم');

/** Keeps a person's address, or their account with it, out of the whole chat, or lets them back. */
export function BanControl({ me, person, access, onChanged }: Props & { me: Me; access: Access }) {
  const [minutes, setMinutes] = useState(24 * 60);
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const { ip, sharedBy, bans } = access;
  const act = (task: () => Promise<unknown>) =>
    run(async () => {
      await task();
      setReason('');
      await onChanged();
    });
  const place = (only?: 'ip') => act(() => post('bans', { person: person.id, minutes, reason, only }));
  const banned = { ip: bans.some((ban) => ban.ip !== null && ban.ip === ip), account: bans.some((ban) => ban.ip === null) };
  const mayBanIp = canBanIp(me, person) && !banned.ip;
  const mayBan = canBan(me, person) && !banned.account;
  return (
    <section aria-label="الحظر" className="space-y-2 py-3">
      <h4 className="font-medium">حظر IP والحساب</h4>
      <p className="text-sm leading-relaxed text-soft">
        {ip ? <>عنوان IP: <bdi dir="ltr" className="text-ink">{ip}</bdi>.</> : 'لا عنوان IP مسجل بعد.'}
        {sharedBy > 0 && ` على العنوان نفسه ${sharedBy} غيره، ويشملهم حظر IP.`}
      </p>
      {bans.map((ban) => (
        <div key={ban.id} className="flex items-center gap-2 rounded-xl border border-rose/50 px-3 py-2">
          <p className="min-w-0 flex-1 text-sm leading-snug">
            <span className="block text-rose">{ban.ip ? <>محظور بـ IP <bdi dir="ltr" className="[overflow-wrap:anywhere]">{ban.ip}</bdi></> : 'الحساب محظور'}</span>
            <span className="block text-xs text-soft [overflow-wrap:anywhere]">{banEnd(ban.until)}{ban.reason && ` · ${ban.reason}`}</span>
          </p>
          {can(me, ban.ip ? 'unbanIp' : 'ban') && (
            <button type="button" disabled={busy} onClick={() => act(() => post(`bans/${ban.id}/lift`, {}))} className="btn btn-quiet !px-3 text-sm">
              <ShieldCheck className="size-4" />
              {ban.ip ? 'فك حظر IP' : 'فك حظر الحساب'}
            </button>
          )}
        </div>
      ))}
      {(mayBanIp || mayBan) && (
        <>
          <div className="grid grid-cols-[2fr_3fr] gap-2">
            <BanPeriod value={minutes} onChange={setMinutes} />
            <BanReason value={reason} onChange={setReason} />
          </div>
          <div className="flex flex-wrap gap-2">
            {mayBanIp && (
              <button type="button" disabled={busy || !ip} onClick={() => place('ip')} className="btn btn-danger flex-1">
                <BanIcon className="size-5" />
                حظر IP
              </button>
            )}
            {mayBan && (
              <button type="button" disabled={busy} onClick={() => place()} className="btn btn-danger flex-1">
                <UserX className="size-5" />
                {mayBanIp && ip ? 'حظر الحساب وIP' : 'حظر الحساب'}
              </button>
            )}
          </div>
          <p className="text-xs leading-relaxed text-soft">حظر IP يمنع كل من يدخل من هذا العنوان، ويزول أثره إن بدّل الشخص شبكته. ولمن يعود من شبكة أخرى احظر الحساب أيضاً.</p>
        </>
      )}
      <ErrorLine>{error}</ErrorLine>
    </section>
  );
}

export const BanReason = ({ value, onChange }: { value: string; onChange: (reason: string) => void }) => (
  <input value={value} maxLength={REASON_MAX} aria-label="سبب الحظر" placeholder="السبب (اختياري)" onChange={(event) => onChange(event.target.value)} className="field min-w-0" />
);

export const BanPeriod = ({ value, onChange }: { value: number; onChange: (minutes: number) => void }) => (
  <select value={value} aria-label="مدة الحظر" onChange={(event) => onChange(Number(event.target.value))} className="field min-w-0 flex-1">
    {BAN_MINUTES.map((option) => <option key={option.minutes} value={option.minutes}>{option.label}</option>)}
  </select>
);
