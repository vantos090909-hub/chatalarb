import { CircleSmall, Crown, Mars, ShieldCheck, Venus } from 'lucide-react';
import { countryName } from '../../shared/countries';
import { findRoom } from '../../shared/rooms';
import { TITLES } from '../../shared/rules';
import type { Gender, Person } from '../../shared/types';
import { FLAGS } from '../chat/flags';

export function Flag({ country }: { country: string | null }) {
  if (!country || !FLAGS[country]) return null;
  const name = countryName(country);
  return (
    <img src={FLAGS[country]} alt={`علم ${name}`} title={name} className="h-3 w-4 shrink-0 rounded-[2px] object-cover ring-1 ring-white/15" />
  );
}

const SIGNS = {
  male: { icon: Mars, label: 'ذكر', color: 'text-[#7fb0ff]' },
  female: { icon: Venus, label: 'أنثى', color: 'text-[#ff9ac6]' },
  neutral: { icon: CircleSmall, label: 'محايد', color: 'text-dim' },
};

export function GenderSign({ gender }: { gender: Gender }) {
  const { icon: Icon, label, color } = SIGNS[gender ?? 'neutral'];
  return <Icon role="img" aria-label={label} strokeWidth={2.5} className={`size-3.5 shrink-0 ${color}`} />;
}

/** A name in the colour its owner chose, with their gender sign and country's flag. */
export function PersonName({ person, className = '' }: { person: Person; className?: string }) {
  const plain = !person.title && (person.role === 'member' || person.role === 'guest');
  return (
    <span className={`flex min-w-0 max-w-full items-center gap-1.5 ${className}`}>
      <bdi className={`truncate ${plain ? 'text-ink' : 'text-gold'}`} style={{ color: person.nameColor ?? undefined }}>
        {person.name}
      </bdi>
      <GenderSign gender={person.gender} />
      <Flag country={person.country} />
    </span>
  );
}

/** A royal title the owner granted. */
export function TitleBadge({ person: { title } }: { person: Pick<Person, 'title'> }) {
  if (!title) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[linear-gradient(100deg,#b8812a,#ffd977,#b8812a)] px-1.5 text-[0.7rem] font-bold leading-[1.15rem] text-night">
      <Crown aria-hidden="true" fill="currentColor" className="size-3" />
      {TITLES[title].label}
    </span>
  );
}

/** Marks someone who rents a room, wherever they appear. */
export function RoomBadge({ person }: { person: Person }) {
  const [first, ...rest] = person.adminOf;
  const room = findRoom(first);
  if (!room) return null;
  const all = person.adminOf.map((id) => findRoom(id)?.name).join('، ');
  return (
    <span title={`أدمن: ${all}`} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal px-1.5 text-[0.7rem] font-bold leading-[1.15rem] text-night">
      <ShieldCheck aria-hidden="true" className="size-3" />
      أدمن {room.name}
      {rest.length > 0 && ` +${rest.length}`}
    </span>
  );
}
