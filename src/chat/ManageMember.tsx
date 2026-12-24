import { useState, type FormEvent } from 'react';
import {
  canChangePoints,
  canChangeTitle,
  canRenameOthers,
  POINTS_STEP_MAX,
  TITLES,
} from '../../shared/rules';
import { ADMIN_POINTS_CAP, can } from '../../shared/permissions';
import type { Me, PersonProfile, Title } from '../../shared/types';
import { post } from '../lib/api';
import { dayFromNow, endOfDay, toDayValue } from '../lib/dates';
import { ErrorLine, useAction } from '../ui/Dialog';
import { DayField } from './DayField';
import { FrameControl } from './FrameControl';
import { BanControl, NameAndLevel } from './PersonControls';
import { RankControl } from './RankControl';

interface Props {
  me: Me;
  profile: PersonProfile;
  onChanged: () => Promise<void>;
}

/** Name, level, points, rank, royal title and ban: whatever the reader's own rank lets them change about this person. */
export function ManageMember({ me, profile, onChanged }: Props) {
  const points = canChangePoints(me, profile);
  const changes = points || canRenameOthers(me, profile) || can(me, 'roles') || can(me, 'rooms') || profile.access !== null;
  // The server refuses any change to the owner; the controls are not even shown.
  if (!changes || profile.role === 'owner' || profile.id === me.id) return null;
  return (
    <section className="divide-y divide-line rounded-xl border border-line px-3">
      <h3 className="py-3 text-sm font-medium text-gold">{profile.role === 'guest' ? 'إدارة الزائر' : 'إدارة العضو'}</h3>
      <NameAndLevel me={me} person={profile} onChanged={onChanged} />
      {points && <Points me={me} profile={profile} onChanged={onChanged} />}
      <RankControl me={me} person={profile} profile={profile} onChanged={onChanged} />
      {canChangeTitle(me, profile) && <Royal key={`${profile.title}-${profile.titleEndsAt}`} profile={profile} onChanged={onChanged} />}
      <FrameControl me={me} person={profile} onChanged={onChanged} />
      {profile.access && <BanControl me={me} person={profile} access={profile.access} onChanged={onChanged} />}
    </section>
  );
}

function Points({ me, profile, onChanged }: Props) {
  const [amount, setAmount] = useState('5');
  const { busy, error, run } = useAction();
  const change = (sign: 1 | -1) =>
    run(async () => {
      await post(`people/${profile.id}/points`, { delta: sign * Number(amount) });
      await onChanged();
    });
  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        void change(1);
      }}
      className="py-3"
    >
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          زيادة أو خصم نقاط
          <input type="number" inputMode="numeric" min={1} max={POINTS_STEP_MAX} required value={amount} onChange={(e) => setAmount(e.target.value)} className="field" />
        </label>
        <button type="submit" disabled={busy} className="btn btn-main">زيادة</button>
        {can(me, 'allPoints') && <button type="button" disabled={busy} onClick={() => change(-1)} className="btn btn-quiet">خصم</button>}
      </div>
      {can(me, 'allPoints') ? (
        <button
          type="button"
          disabled={busy || profile.points === 0}
          onClick={() =>
            run(async () => {
              await post(`people/${profile.id}/points`, { to: 0 });
              await onChanged();
            })
          }
          className="mt-1 min-h-9 text-sm text-rose underline underline-offset-4 disabled:opacity-50"
        >
          تصفير النقاط والمستوى
        </button>
      ) : (
        <p className="mt-1 text-xs text-soft">زيادة فقط، وحتى المستوى {ADMIN_POINTS_CAP}. لا يُخصم شيء من رصيدك.</p>
      )}
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}

function Royal({ profile, onChanged }: Omit<Props, 'me'>) {
  const [title, setTitle] = useState<Title | ''>(profile.title ?? '');
  const [day, setDay] = useState(profile.titleEndsAt ? toDayValue(new Date(profile.titleEndsAt)) : dayFromNow(30));
  const { busy, error, run } = useAction();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await post(`people/${profile.id}/title`, title ? { title, until: endOfDay(day) } : { title: null });
          await onChanged();
        });
      }}
      className="space-y-2 py-3"
    >
      <label className="flex flex-col gap-1 text-sm text-soft">
        اللقب الملكي، وله مزايا العضو المميز
        <select value={title} onChange={(event) => setTitle(event.target.value as Title | '')} className="field">
          <option value="">بلا لقب</option>
          {Object.entries(TITLES).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {title && <DayField label="ينتهي اللقب في" value={day} onChange={setDay} required />}
      <ErrorLine>{error}</ErrorLine>
      <button type="submit" disabled={busy || (!title && !profile.title)} className="btn btn-quiet w-full">حفظ اللقب</button>
    </form>
  );
}
