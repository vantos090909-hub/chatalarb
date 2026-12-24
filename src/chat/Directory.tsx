import { roomLabel, type Room } from '../../shared/rooms';
import { ROLE_LABELS } from '../../shared/rules';
import type { FoundPerson, Me, Person } from '../../shared/types';
import { findRoom } from '../lib/rooms';
import { useData } from '../lib/useData';
import { ErrorLine } from '../ui/Dialog';
import { VipButton } from '../ui/VipButton';
import { EmptyNote, PersonRow } from './PersonRow';

const RELOAD_MS = 20_000;

/** Connected, away for a few minutes, or gone. */
export const presenceText = ({ online, away }: Person) => (away ? 'بعيد مؤقتاً' : online ? 'متصل الآن' : 'غير متصل');

export function placeText({ person, roomId }: FoundPerson): string {
  const room = findRoom(roomId);
  return room ? `${person.away ? 'بعيد مؤقتاً · ' : ''}في ${roomLabel(room)}` : presenceText(person);
}

interface ListProps {
  me: Me;
  onProfile: (person: Person) => void;
}

/** Everyone online: this room first, kept current by the engine, then the other rooms. */
export function OnlineList({ me, room, people, online, onProfile, onVip }: ListProps & { room: Room; people: Person[]; online: number; onVip: () => void }) {
  const { data, error } = useData<{ people: FoundPerson[] }>('directory?list=online', online, RELOAD_MS);
  const here = new Set(people.map(({ id }) => id));
  const others = data?.people.filter(({ person }) => !here.has(person.id)) ?? [];
  const detail = (person: Person) => `${person.id === me.id ? 'أنت · ' : ''}${ROLE_LABELS[person.role]}${person.away ? ' · بعيد' : ''}`;

  return (
    <>
      <VipButton onClick={onVip} />
      <ErrorLine>{error}</ErrorLine>
      <h3 className="px-1.5 py-1 text-xs font-medium text-gold">
        في {roomLabel(room)} ({people.length})
      </h3>
      <ul>
        {people.map((person) => <PersonRow dense key={person.id} person={person} detail={detail(person)} onOpen={onProfile} />)}
      </ul>
      {others.length > 0 && (
        <>
          <h3 className="px-1.5 py-1 text-xs font-medium text-gold">في بقية الغرف ({others.length})</h3>
          <ul>
            {others.map((found) => (
              <PersonRow dense key={found.person.id} person={found.person} detail={placeText(found)} onOpen={onProfile} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Owner, staff, royal titles and VIPs; or the members with the most points, in order. */
export function Ranking({ list, onProfile }: { list: 'vip' | 'rich'; onProfile: (person: Person) => void }) {
  const { data, error } = useData<{ people: FoundPerson[] }>(`directory?list=${list}`);
  const rich = list === 'rich';
  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;
  return (
    <>
      <p className="px-2 py-2 text-sm leading-relaxed text-soft">
        {rich ? 'الأعضاء الأعلى نقاطاً في الشات كله.' : 'المالك والإدارة وأصحاب الألقاب الملكية والأعضاء المميزون.'}
      </p>
      {data.people.length === 0 && <EmptyNote>{rich ? 'لا نقاط بعد.' : 'لا أحد هنا بعد.'}</EmptyNote>}
      <ol>
        {data.people.map((found, index) => (
          <PersonRow
            key={found.person.id}
            person={found.person}
            lead={rich && <span className={`w-6 shrink-0 text-center font-bold ${index < 3 ? 'text-gold' : 'text-dim'}`}>{index + 1}</span>}
            detail={rich ? `النقاط ${found.person.points}` : `${ROLE_LABELS[found.person.role]} · ${placeText(found)}`}
            onOpen={onProfile}
          />
        ))}
      </ol>
    </>
  );
}
