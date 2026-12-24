import { AudioLines, Headphones, Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import type { Room } from '../../shared/rooms';
import { canSpeakIn } from '../../shared/rules';
import type { Me, Person } from '../../shared/types';
import { useVoice } from '../lib/voice';
import { LevelStar } from '../ui/LevelStar';
import { Name } from '../ui/PersonName';

interface Props {
  me: Me;
  room: Room;
  /** How many are in the voice, for those who have not joined. */
  count: { people: number; speakers: number };
  muted: boolean;
  /** False while this person is kept out of the room. */
  open: boolean;
  /** Folded away, it keeps its connection. */
  shown: boolean;
  onPerson: (person: Person) => void;
}

const button = 'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium disabled:opacity-50';

/** The live voice of a room, apart from its messages: several people speak at once and anyone listens. */
export function VoiceBox({ me, room, count, muted, open, shown, onPerson }: Props) {
  const { voice, state } = useVoice(room.id, open);
  if (!open) return null;
  const inside = state.phase !== 'off';
  const speakers = state.seats.filter((seat) => seat.speaking);
  const people = inside ? state.seats.length : count.people;
  const talking = inside ? speakers.length : count.speakers;
  const speaks = canSpeakIn(me, room) && !muted;

  return (
    <section aria-label="البث الصوتي المباشر" hidden={!shown && !state.blocked} className="shrink-0 border-b border-line bg-deep px-3 py-1">
      <div className="flex items-center gap-2">
        <AudioLines aria-hidden="true" className={`size-5 shrink-0 ${talking > 0 ? 'text-teal' : 'text-dim'}`} />
        <div className="min-w-0 flex-1 leading-tight">
          <h2 className="truncate text-xs font-bold text-gold sm:text-sm">بث صوت مباشر</h2>
          <p role="status" className="truncate text-tiny text-soft">
            {state.phase === 'joining' ? 'جارٍ الدخول…' : people === 0 ? 'لا أحد فيه الآن' : `يتحدث ${talking} · الحاضرون ${people}`}
          </p>
        </div>
        {inside ? (
          <>
            {state.speaking ? (
              <button type="button" onClick={voice.mute} className={`${button} border-teal bg-teal text-night`}>
                <MicOff aria-hidden="true" className="size-4" />
                أوقف المايك
              </button>
            ) : (
              speaks && (
                <button type="button" disabled={state.phase === 'joining'} onClick={() => void voice.join(true)} className={`${button} border-teal text-teal hover:bg-raise`}>
                  <Mic aria-hidden="true" className="size-4" />
                  تحدّث
                </button>
              )
            )}
            <button type="button" onClick={() => voice.leave()} aria-label="خروج من البث" title="خروج من البث" className={`${button} border-rose/60 text-rose hover:bg-raise`}>
              <PhoneOff aria-hidden="true" className="size-4" />
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => void voice.join(false)} className={`${button} border-line text-ink hover:bg-raise`}>
              <Headphones aria-hidden="true" className="size-4" />
              استمع
            </button>
            {speaks && (
              <button type="button" onClick={() => void voice.join(true)} className={`${button} border-teal text-teal hover:bg-raise`}>
                <Mic aria-hidden="true" className="size-4" />
                تحدّث
              </button>
            )}
          </>
        )}
      </div>
      {inside && speakers.length > 0 && (
        <ul aria-label="المتحدثون الآن" className="flex gap-1.5 overflow-x-auto pb-1 pt-2 [scrollbar-width:none]">
          {speakers.map(({ session, person, ignored }) => {
            const mine = session === state.session;
            const here = mine || state.heard.includes(session);
            return (
              <li key={session} className="shrink-0">
                <button type="button" onClick={() => onPerson(person)} className={`flex min-h-9 max-w-44 items-center gap-1.5 rounded-lg border px-1.5 ${here ? 'border-teal' : 'border-line'}`}>
                  <LevelStar person={person} className="size-6" />
                  <span className="min-w-0 text-start leading-tight">
                    <Name className="name-line block text-xs font-bold">{person.name}</Name>
                    <span className={`block text-tiny ${here ? 'text-teal' : 'text-soft'}`}>{mine ? 'أنت تتحدث' : ignored ? 'تتجاهله' : here ? 'يتحدث' : 'جارٍ الاتصال…'}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {state.blocked && (
        <button type="button" onClick={voice.unblock} className="btn btn-main my-1 w-full">
          <Volume2 className="size-5" />
          شغّل الصوت
        </button>
      )}
      {inside && state.weak && <p className="pb-1 text-xs text-soft">تعذّر وصول الصوت مع بعض الحاضرين. تمنعه بعض شبكات الجوال، فجرّب شبكة Wi-Fi.</p>}
      {state.error && <p role="alert" className="pb-1 text-xs text-rose">{state.error}</p>}
    </section>
  );
}
