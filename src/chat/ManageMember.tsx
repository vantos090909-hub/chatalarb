import { useState, type FormEvent, type ReactNode } from 'react';
import { findRoom, ROOMS } from '../../shared/rooms';
import {
  ASSIGNABLE_ROLES,
  canChangePoints,
  canChangeRole,
  DAILY_POINTS_DEFAULT,
  DAILY_POINTS_MAX,
  POINTS_STEP_MAX,
  ROLE_LABELS,
  TITLES,
} from '../../shared/rules';
import type { Me, PersonProfile, Role, Title } from '../../shared/types';
import { post } from '../lib/api';
import { dateText, dayFromNow, endOfDay, toDayValue } from '../lib/dates';
import { ErrorLine, useAction } from '../ui/Dialog';

interface Props {
  me: Me;
  profile: PersonProfile;
  onChanged: () => Promise<void>;
}

/** Points, ranks, royal titles and room rentals, for the owner. */
export function ManageMember({ me, profile, onChanged }: Props) {
  const points = canChangePoints(me, profile);
  const role = canChangeRole(me, profile);
  if (!points && !role) return null;
  return (
    <section className="divide-y divide-line rounded-xl border border-line px-3">
      <h3 className="py-3 text-sm font-medium text-gold">إدارة العضو</h3>
      {points && <Points profile={profile} onChanged={onChanged} />}
      {role && <Rank key={`${profile.role}-${profile.roleEndsAt}`} profile={profile} onChanged={onChanged} />}
      {role && <Royal key={`${profile.title}-${profile.titleEndsAt}`} profile={profile} onChanged={onChanged} />}
      {role && <Rent profile={profile} onChanged={onChanged} />}
    </section>
  );
}

type PartProps = Omit<Props, 'me'>;

function Points({ profile, onChanged }: PartProps) {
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
          عدد النقاط
          <input type="number" inputMode="numeric" min={1} max={POINTS_STEP_MAX} required value={amount} onChange={(e) => setAmount(e.target.value)} className="field" />
        </label>
        <button type="submit" disabled={busy} className="btn btn-main">زيادة</button>
        <button type="button" disabled={busy} onClick={() => change(-1)} className="btn btn-quiet">خصم</button>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}

function Rank({ profile, onChanged }: PartProps) {
  const [role, setRole] = useState<Role>(profile.role);
  const [day, setDay] = useState(profile.roleEndsAt ? toDayValue(new Date(profile.roleEndsAt)) : '');
  const { busy, error, run } = useAction();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await post(`people/${profile.id}/role`, { role, until: day ? endOfDay(day) : null });
          await onChanged();
        });
      }}
      className="space-y-2 py-3"
    >
      <label className="flex flex-col gap-1 text-sm text-soft">
        الرتبة
        <select value={role} onChange={(event) => setRole(event.target.value as Role)} className="field">
          {ASSIGNABLE_ROLES.map((id) => <option key={id} value={id}>{ROLE_LABELS[id]}</option>)}
        </select>
      </label>
      {role !== 'member' && (
        <DayField label="تنتهي الرتبة في" value={day} onChange={setDay}>
          <button type="button" aria-pressed={day === ''} onClick={() => setDay('')} className={chip(day === '')}>
            بلا انتهاء
          </button>
        </DayField>
      )}
      <ErrorLine>{error}</ErrorLine>
      <button type="submit" disabled={busy} className="btn btn-quiet w-full">حفظ الرتبة</button>
    </form>
  );
}

function Royal({ profile, onChanged }: PartProps) {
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
        اللقب الملكي، وله مزايا VIP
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

function Rent({ profile, onChanged }: PartProps) {
  const [room, setRoom] = useState(profile.rentals[0]?.roomId ?? '');
  const current = profile.rentals.find((rental) => rental.roomId === room);
  const [day, setDay] = useState(() => (current ? toDayValue(new Date(current.endsAt)) : dayFromNow(30)));
  const [daily, setDaily] = useState(String(current?.dailyPoints ?? DAILY_POINTS_DEFAULT));
  const { busy, error, run } = useAction();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await post('rentals', { room, person: profile.id, until: endOfDay(day), dailyPoints: Number(daily) });
          await onChanged();
        });
      }}
      className="space-y-2 py-3"
    >
      <h4 className="font-medium">تأجير غرفة</h4>
      {profile.rentals.map((rental) => (
        <div key={rental.roomId} className="flex items-center gap-2 text-sm">
          <span className="flex-1">
            {findRoom(rental.roomId)?.name} حتى {dateText(rental.endsAt)}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await post('rentals/end', { room: rental.roomId });
                await onChanged();
              })
            }
            className="min-h-11 px-2 text-rose underline underline-offset-4"
          >
            إنهاء
          </button>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm text-soft">
          الغرفة
          <select required value={room} onChange={(event) => setRoom(event.target.value)} className="field">
            <option value="" disabled>اختر</option>
            {ROOMS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-soft">
          حد النقاط اليومي
          <input type="number" inputMode="numeric" min={0} max={DAILY_POINTS_MAX} required value={daily} onChange={(e) => setDaily(e.target.value)} className="field" />
        </label>
      </div>
      <DayField label="ينتهي التأجير في" value={day} onChange={setDay} required />
      <ErrorLine>{error}</ErrorLine>
      <button type="submit" disabled={busy || !room} className="btn btn-quiet w-full">
        {current ? 'تجديد التأجير' : 'تأجير الغرفة'}
      </button>
    </form>
  );
}

const chip = (on: boolean) =>
  `min-h-9 rounded-full border px-3 text-sm ${on ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'}`;

const PERIODS = [
  { days: 7, label: 'أسبوع' },
  { days: 30, label: 'شهر' },
  { days: 90, label: '3 أشهر' },
  { days: 365, label: 'سنة' },
];

interface DayFieldProps {
  label: string;
  value: string;
  onChange: (day: string) => void;
  required?: boolean;
  children?: ReactNode;
}

/** An end date, with the usual periods one press away. */
function DayField({ label, value, onChange, required, children }: DayFieldProps) {
  return (
    <div className="space-y-2">
      <label className="flex flex-col gap-1 text-sm text-soft">
        {label}
        <input type="date" required={required} min={dayFromNow(0)} value={value} onChange={(event) => onChange(event.target.value)} className="field" />
      </label>
      <div className="flex flex-wrap gap-1">
        {PERIODS.map(({ days, label: name }) => {
          const day = dayFromNow(days);
          return (
            <button key={days} type="button" aria-pressed={value === day} onClick={() => onChange(day)} className={chip(value === day)}>
              {name}
            </button>
          );
        })}
        {children}
      </div>
    </div>
  );
}
