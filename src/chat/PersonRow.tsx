import type { ReactNode } from 'react';
import { ROLE_LABELS } from '../../shared/rules';
import type { Person } from '../../shared/types';
import { LevelStar } from '../ui/LevelStar';
import { AwardIcons, PersonName, RoomBadge, TitleBadge } from '../ui/PersonName';

interface Props {
  person: Person;
  /** Before the star, for a place in a ranking. */
  lead?: ReactNode;
  detail?: ReactNode;
  onOpen: (person: Person) => void;
  /** Set when pressing the row opens something under it. */
  expanded?: boolean;
  children?: ReactNode;
}

export function PersonRow({ person, lead, detail, onOpen, expanded, children }: Props) {
  return (
    <li className="flex items-center gap-1 rounded-lg pe-1 hover:bg-raise">
      <button
        type="button"
        onClick={() => onOpen(person)}
        aria-expanded={expanded}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 text-start focus-visible:-outline-offset-2"
      >
        {lead}
        <LevelStar person={person} online={person.online} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <PersonName person={person} className="font-medium" />
            <AwardIcons person={person} />
          </span>
          <span className="flex min-w-0 items-center gap-2 text-sm text-soft">
            <span className="truncate">{detail ?? ROLE_LABELS[person.role]}</span>
            <TitleBadge person={person} />
            <RoomBadge person={person} />
          </span>
        </span>
      </button>
      {children}
    </li>
  );
}

export const EmptyNote = ({ children }: { children: ReactNode }) => (
  <p className="px-3 py-6 text-sm leading-relaxed text-soft">{children}</p>
);
