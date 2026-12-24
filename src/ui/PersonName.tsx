import { CircleSmall, Crown, Mars, ShieldCheck, Venus } from 'lucide-react';
import { countryName } from '../../shared/countries';
import { AWARDS, DIAMOND_LEVEL, isStaff, TITLES } from '../../shared/rules';
import type { Award, Gender, Person } from '../../shared/types';
import { FLAGS } from '../chat/flags';
import { directionOf, drawn, drawnName, isOrnate } from '../lib/arabic';
import { colorOf, display } from '../lib/display';
import { findRoom } from '../lib/rooms';
import diamond from './royal/diamond.svg';
import { OwnerTitle } from './OwnerTitle';

/** Anyone's name, wherever it is written: letters joined, in its own direction. */
export function Name({ children, className = '', color }: NameProps) {
  const text = drawnName(children);
  return (
    <bdi dir={directionOf(children)} className={`${className} ${isOrnate(text) ? 'font-naskh' : ''}`} style={color ? { color } : undefined}>
      {text}
    </bdi>
  );
}
interface NameProps {
  children: string;
  className?: string;
  color?: string | null;
}

/** A sentence that may contain names: letters joined, and in the ornate font only when it needs one. */
export function Words({ children }: { children: string }) {
  const text = drawn(children);
  return isOrnate(text) ? <span className="font-naskh">{text}</span> : <>{text}</>;
}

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

/** A name in the colour its owner chose, or the chat owner's royal title, with their gender sign and country's flag. */
export function PersonName({ person, className = '', shine }: { person: Person; className?: string; shine?: boolean }) {
  const { goldNames, diamonds } = display();
  const gold = person.title !== null || isStaff(person.role) || (person.role === 'vip' && goldNames);
  return (
    <span className={`flex min-w-0 max-w-full items-center gap-1.5 ${className}`}>
      {person.role === 'owner' ? (
        <OwnerTitle name={person.name} color={person.nameColor} shine={shine} />
      ) : (
        <Name className={`name-line ${gold ? 'text-gold' : 'text-ink'}`} color={colorOf(person, person.nameColor)}>{person.name}</Name>
      )}
      {diamonds && person.role !== 'guest' && person.role !== 'owner' && person.points >= DIAMOND_LEVEL && (
        <img src={diamond} alt={`المستوى ${DIAMOND_LEVEL} وما فوق`} className="size-3.5 shrink-0" />
      )}
      <GenderSign gender={person.gender} />
      <Flag country={person.country} />
    </span>
  );
}

/** Awards in the order the panel lists them. */
export const sortAwards = (awards: Award[]) => (Object.keys(AWARDS) as Award[]).filter((id) => awards.includes(id));

/** The first few awards beside a name; the profile lists them all. */
export function AwardIcons({ person, max = 3 }: { person: Pick<Person, 'awards'>; max?: number }) {
  const awards = sortAwards(person.awards);
  if (awards.length === 0) return null;
  const names = awards.map((id) => AWARDS[id].label).join('، ');
  return (
    <span role="img" aria-label={`أوسمة: ${names}`} title={names} className="inline-flex shrink-0 items-center gap-0.5 text-sm leading-none">
      {awards.slice(0, max).map((id) => <span key={id}>{AWARDS[id].icon}</span>)}
      {awards.length > max && <span className="text-xs text-soft">+{awards.length - max}</span>}
    </span>
  );
}

/** A royal title the owner granted. */
export function TitleBadge({ person: { title } }: { person: Pick<Person, 'title'> }) {
  if (!title) return null;
  const { crown, royalTitles } = display();
  return (
    <span className={royalTitles ? 'royal-badge' : 'inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/60 px-1.5 text-tiny leading-[1.15rem] text-gold'}>
      {crown && <Crown aria-hidden="true" fill="currentColor" className="size-3" />}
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
    <span title={`مستأجر: ${all}`} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal px-1.5 text-tiny font-bold leading-[1.15rem] text-night">
      <ShieldCheck aria-hidden="true" className="size-3" />
      مستأجر {room.name}
      {rest.length > 0 && ` +${rest.length}`}
    </span>
  );
}
