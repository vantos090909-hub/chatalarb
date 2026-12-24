import { useState, type FormEvent } from 'react';
import { assignableRoles, canChangeRole, canRentTo, DAILY_POINTS_DEFAULT, DAILY_POINTS_MAX, ROLE_LABELS } from '../../shared/rules';
import type { Me, Person, PersonProfile, Role } from '../../shared/types';
import { post } from '../lib/api';
import { dateText, dayFromNow, endOfDay, momentText, toDayValue } from '../lib/dates';
import { findRoom, rooms } from '../lib/rooms';
import { ErrorLine, useAction } from '../ui/Dialog';
import { Name } from '../ui/PersonName';
import { DayField, periodChip } from './DayField';

interface Props {
  me: Me;
  person: Person;
  /** The full profile, where it is on screen: end dates and who gave the rank. */
  profile?: PersonProfile;
  onChanged: () => Promise<void> | void;
}

const TENANT = 'tenant';

/** One list with every rank, a rented room among them. Approving applies it at once and writes who gave it and when. */
export function RankControl({ me, person, profile, onChanged }: Props) {
  const ranks = canChangeRole(me, person) ? assignableRoles(me) : [];
  const rents = canRentTo(me, person);
  const [chosen, setChosen] = useState<Role | typeof TENANT>(ranks.includes(person.role) ? person.role : (ranks[0] ?? TENANT));
  const [day, setDay] = useState(profile?.roleEndsAt ? toDayValue(new Date(profile.roleEndsAt)) : '');
  const [rentDay, setRentDay] = useState(dayFromNow(30));
  const [room, setRoom] = useState('');
  const [daily, setDaily] = useState(String(DAILY_POINTS_DEFAULT));
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  if (ranks.length === 0 && !rents) return null;

  const timed = chosen !== TENANT && chosen !== 'member' && chosen !== 'guest';
  const act = (message: string, task: () => Promise<unknown>) =>
    run(async () => {
      setDone(null);
      await task();
      await onChanged();
      setDone(message);
    });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (chosen === TENANT) {
      void act('أصبح مستأجر الغرفة.', () => post('rentals', { room, person: person.id, until: endOfDay(rentDay), dailyPoints: Number(daily) }));
    } else {
      void act(`الرتبة الآن: ${ROLE_LABELS[chosen]}`, () => post(`people/${person.id}/role`, { role: chosen, until: timed && day ? endOfDay(day) : null }));
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2 py-3">
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          الرتبة
          <select value={chosen} onChange={(event) => setChosen(event.target.value as Role | typeof TENANT)} className="field">
            {ranks.includes('coowner') && <option value="coowner">{ROLE_LABELS.coowner}</option>}
            {rents && <option value={TENANT}>مستأجر غرفة</option>}
            {ranks.filter((role) => role !== 'coowner').map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
          </select>
        </label>
        <button type="submit" disabled={busy || (chosen === TENANT && !room)} className="btn btn-main">اعتماد</button>
      </div>

      {chosen === TENANT && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-sm text-soft">
              الغرفة
              <select required value={room} onChange={(event) => setRoom(event.target.value)} className="field">
                <option value="" disabled>اختر</option>
                {rooms().map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-sm text-soft">
              حد النقاط اليومي
              <input type="number" inputMode="numeric" min={0} max={DAILY_POINTS_MAX} required value={daily} onChange={(event) => setDaily(event.target.value)} className="field" />
            </label>
          </div>
          <DayField label="ينتهي التأجير في" value={rentDay} onChange={setRentDay} required />
        </>
      )}
      {timed && (
        <DayField label="تنتهي الرتبة في (اختياري)" value={day} onChange={setDay}>
          <button type="button" aria-pressed={day === ''} onClick={() => setDay('')} className={periodChip(day === '')}>
            بلا انتهاء
          </button>
        </DayField>
      )}
      {chosen === 'coowner' && <p className="text-xs leading-relaxed text-soft">يدير الشات كله تحتك: لا يرى المحادثات الخاصة، ولا يغيّر المصفوفة، ولا يمس حسابك. وتسحبها منه متى شئت.</p>}
      {person.role === 'guest' && chosen !== 'guest' && chosen !== TENANT && (
        <p className="text-xs leading-relaxed text-soft">الزائر بلا كلمة مرور، فتبقى رتبته على متصفحه هذا فقط. ليدخل من جهاز آخر عليه أن ينشئ حساباً.</p>
      )}

      {rents &&
        person.adminOf.map((id) => {
          const rental = profile?.rentals.find(({ roomId }) => roomId === id);
          return (
            <div key={id} className="flex items-center gap-2 text-sm">
              <span className="flex-1">
                مستأجر {findRoom(id)?.name}
                {rental && ` حتى ${dateText(rental.endsAt)}`}
              </span>
              <button type="button" disabled={busy} onClick={() => act('سُحب التأجير.', () => post('rentals/end', { room: id }))} className="min-h-9 px-2 text-rose underline underline-offset-4">
                سحب
              </button>
            </div>
          );
        })}
      {profile?.rankedBy && (
        <p className="text-xs leading-relaxed text-soft">
          آخر تغيير: {ROLE_LABELS[profile.rankedBy.role]}، منحها <Name className="text-ink">{profile.rankedBy.name || 'الإدارة'}</Name> في {momentText(profile.rankedBy.at)}.
        </p>
      )}
      {done && !error && <p role="status" className="text-sm text-teal">{done}</p>}
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}
