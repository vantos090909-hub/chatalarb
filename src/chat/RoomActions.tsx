import { useState, type FormEvent } from 'react';
import { DoorOpen, Gift, MicOff } from 'lucide-react';
import { roomLabel, type Room } from '../../shared/rooms';
import { canGift, canSanction, SANCTION_MINUTES } from '../../shared/rules';
import type { Me, Person, SanctionKind } from '../../shared/types';
import { post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { ErrorLine, useAction } from '../ui/Dialog';

interface Props {
  engine: ChatEngine;
  me: Me;
  person: Person;
  room: Room;
  onChanged: () => Promise<void>;
}

/** Kick, mute and gifts of points, only in the room on screen and only for people below the caller there. */
export function RoomActions({ engine, me, person, room, onChanged }: Props) {
  const [minutes, setMinutes] = useState(60);
  const [amount, setAmount] = useState('1');
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const sanctions = canSanction(me, person, room.id);
  const gifts = canGift(me, person, room.id);
  if (person.id === me.id || (!sanctions && !gifts)) return null;

  const act = (message: string, task: () => Promise<unknown>) =>
    run(async () => {
      setDone(null);
      await task();
      setDone(message);
      engine.poke();
      await onChanged();
    });
  const sanction = (kind: SanctionKind, message: string) =>
    act(message, () => post('room/sanction', { room: room.id, person: person.id, kind, minutes }));

  return (
    <section className="space-y-3 rounded-xl border border-teal/50 p-3">
      <h3 className="text-sm font-medium text-teal">التحكم في {roomLabel(room)}</h3>
      {sanctions && (
        <>
          <label className="flex flex-col gap-1 text-sm text-soft">
            المدة
            <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} className="field">
              {SANCTION_MINUTES.map((option) => (
                <option key={option.minutes} value={option.minutes}>{option.label}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => sanction('mute', 'كُتم في هذه الغرفة.')} className="btn btn-quiet">
              <MicOff className="size-5" />
              كتم
            </button>
            <button type="button" disabled={busy} onClick={() => sanction('kick', 'طُرد من هذه الغرفة.')} className="btn btn-danger">
              <DoorOpen className="size-5" />
              طرد
            </button>
          </div>
        </>
      )}
      {gifts && (
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void act('وصلت النقاط.', () => post('room/gift', { room: room.id, person: person.id, amount: Number(amount) }));
          }}
          className="flex items-end gap-2"
        >
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
            نقاط من رصيدك اليومي
            <input type="number" inputMode="numeric" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="field" />
          </label>
          <button type="submit" disabled={busy} className="btn btn-main">
            <Gift className="size-5" />
            منح
          </button>
        </form>
      )}
      {done && !error && <p role="status" className="text-sm text-teal">{done}</p>}
      <ErrorLine>{error}</ErrorLine>
    </section>
  );
}
