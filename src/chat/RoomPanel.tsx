import { useCallback, useEffect, useState } from 'react';
import type { Room } from '../../shared/rooms';
import { can } from '../../shared/permissions';
import type { Look, Me, Person, RoomControl, Sanction } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import { dateText, untilText } from '../lib/dates';
import type { ChatEngine } from '../lib/engine';
import { ErrorLine, useAction } from '../ui/Dialog';
import { EmptyNote, PersonRow } from './PersonRow';
import { partsOf, RoomCustomize } from './RoomCustomize';
import { Name } from '../ui/PersonName';

interface Props {
  engine: ChatEngine;
  me: Me;
  room: Room;
  onProfile: (person: Person) => void;
  look: Look | null;
  /** The list reloads when a profile closes, since kicks and mutes happen there. */
  paused: boolean;
}

/** The control panel of the room on screen, for whoever runs it. */
export function RoomPanel({ engine, me, room, onProfile, look, paused }: Props) {
  const [control, setControl] = useState<RoomControl | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const load = useCallback(async () => {
    try {
      setControl(await get<RoomControl>(`room?room=${room.id}`));
      setFailed(null);
    } catch (cause) {
      setFailed(errorText(cause));
    }
  }, [room.id]);
  useEffect(() => {
    if (!paused) void load();
  }, [load, paused]);

  if (!control) return failed ? <ErrorLine>{failed}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;
  const { rental, tenant, sanctions } = control;
  const parts = partsOf(me, room);

  const lift = ({ roomId, person, kind }: Sanction) =>
    run(async () => {
      await post('room/sanction', { room: roomId, person: person.id, kind, minutes: 0 });
      await load();
      engine.poke();
    });

  return (
    <div className="space-y-5 pb-4">
      <section className="px-2 pt-2">
        {rental && tenant && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {tenant.id !== me.id && (
              <>
                <dt className="text-soft">مستأجر الغرفة</dt>
                <dd><Name>{tenant.name}</Name></dd>
              </>
            )}
            <dt className="text-soft">ينتهي التأجير</dt>
            <dd>{dateText(rental.endsAt)}</dd>
            <dt className="text-soft">نقاط اليوم</dt>
            <dd>
              مُنح {rental.usedToday} من {rental.dailyPoints}
            </dd>
          </dl>
        )}
        <p className="mt-3 text-sm leading-relaxed text-soft">
          للطرد أو الكتم أو منح النقاط افتح ملف العضو من الغرفة. وللحذف أو التثبيت اضغط على الرسالة نفسها.
        </p>
      </section>

      {parts.length > 0 && (
        <section className="px-2">
          <h3 className="py-2 text-sm font-medium text-gold">تخصيص الغرفة</h3>
          <RoomCustomize engine={engine} room={room} look={look} parts={parts} />
        </section>
      )}

      <section>
        <h3 className="px-2 py-2 text-sm font-medium text-gold">المطرودون والمكتومون</h3>
        <ErrorLine>{failed ?? error}</ErrorLine>
        {sanctions.length === 0 && <p className="px-2 text-sm text-soft">لا أحد مطرود أو مكتوم في هذه الغرفة.</p>}
        <ul>
          {sanctions.map((entry) => (
            <PersonRow
              key={`${entry.roomId}-${entry.person.id}-${entry.kind}`}
              person={entry.person}
              detail={`${entry.kind === 'kick' ? 'مطرود' : 'مكتوم'} ${entry.roomId === '*' ? 'في كل الغرف ' : ''}حتى ${untilText(entry.until)}`}
              onOpen={onProfile}
            >
              {entry.person.id !== me.id && (entry.roomId !== '*' || can(me, 'sanction')) && (
                <button type="button" disabled={busy} onClick={() => lift(entry)} className="min-h-11 whitespace-nowrap px-2 text-sm text-teal underline underline-offset-4">
                  {entry.kind === 'kick' ? 'إلغاء الطرد' : 'إلغاء الكتم'}
                </button>
              )}
            </PersonRow>
          ))}
        </ul>
      </section>
    </div>
  );
}
