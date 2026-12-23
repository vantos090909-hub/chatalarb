import { Crown, Pin, PinOff } from 'lucide-react';
import { TITLES } from '../../shared/rules';
import type { Message, Person, Star } from '../../shared/types';
import type { Entrance } from '../lib/engine';
import { LevelStar } from '../ui/LevelStar';

const CROWNS = ['text-[#ffd35c]', 'text-[#d5dde6]', 'text-[#e09a62]'];
const PLACES = ['الأول', 'الثاني', 'الثالث'];

/** Today's three biggest earners. */
export function StarsBar({ stars, onPerson }: { stars: Star[]; onPerson: (person: Person) => void }) {
  if (stars.length === 0) return null;
  return (
    <section aria-label="نجوم التفاعل اليوم" className="flex shrink-0 items-center gap-2 border-b border-line bg-deep px-3 short:hidden">
      <h2 className="shrink-0 text-xs text-gold sm:text-sm">نجوم اليوم</h2>
      <ol className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
        {stars.map(({ person, points }, index) => (
          <li key={person.id} className="min-w-0 max-w-52 flex-1 sm:flex-none">
            <button type="button" onClick={() => onPerson(person)} className="flex min-h-12 w-full items-center gap-1.5 rounded-lg px-1 text-start hover:bg-raise focus-visible:-outline-offset-2">
              <span className="relative shrink-0 pt-2">
                <LevelStar person={person} className="size-7" />
                <Crown role="img" aria-label={PLACES[index]} fill="currentColor" className={`absolute top-0 start-1/2 size-3 translate-x-1/2 ${CROWNS[index]}`} />
              </span>
              <span className="min-w-0 leading-tight">
                <bdi className="block truncate text-xs font-bold sm:text-sm">{person.name}</bdi>
                <span className="block text-[0.7rem] text-teal">
                  <bdi dir="ltr">+{points}</bdi>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

const KIND = { text: '', image: 'صورة', video: 'فيديو', audio: 'رسالة صوتية' };

export function PinnedBar({ message, onUnpin }: { message: Message | null; onUnpin?: () => void }) {
  if (!message) return null;
  return (
    <section aria-label="الرسالة المثبتة" className="flex shrink-0 items-start gap-2.5 border-b border-gold/40 bg-gold-deep/60 ps-3 short:hidden">
      <Pin aria-hidden="true" className="mt-2.5 size-4 shrink-0 text-gold" />
      <details className="group min-w-0 flex-1 py-2 text-sm last:pe-3">
        <summary className="cursor-pointer list-none truncate group-open:whitespace-normal [&::-webkit-details-marker]:hidden">
          <bdi className="font-bold text-gold">{message.sender.name}</bdi>{' '}
          <bdi className="[overflow-wrap:anywhere]">{message.kind === 'text' ? message.body : KIND[message.kind]}</bdi>
        </summary>
      </details>
      {onUnpin && (
        <button type="button" onClick={onUnpin} aria-label="إلغاء التثبيت" className="icon-btn !h-9">
          <PinOff className="size-4" />
        </button>
      )}
    </section>
  );
}

/** Coloured strips over the top of the conversation when the owner, a royal title or a VIP comes in. */
export function Entrances({ entrances }: { entrances: Entrance[] }) {
  return (
    <div role="status" className="pointer-events-none relative z-20 h-0">
      <ul className="absolute inset-x-3 top-2 space-y-2">
        {entrances.map(({ id, person }) => {
          const owner = person.role === 'owner';
          const greeting = owner ? 'وصل المالك' : person.title ? `وصل ${TITLES[person.title].definite}` : 'دخل عضو VIP';
          return (
            <li
              key={id}
              className={`mx-auto flex w-fit max-w-full animate-enter items-center gap-2 rounded-full border px-4 py-1.5 font-bold shadow-lg shadow-night ${
                owner || person.title
                  ? 'border-[#ffe7a8] bg-[linear-gradient(100deg,#b8812a,#ffd977,#b8812a)] text-night'
                  : 'border-[#d9b8ff] bg-[linear-gradient(100deg,#5a2f8f,#9a5fd6,#5a2f8f)] text-white'
              }`}
            >
              <Crown aria-hidden="true" fill="currentColor" className="size-5 shrink-0" />
              <span className="truncate">
                {greeting} <bdi>{person.name}</bdi>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
