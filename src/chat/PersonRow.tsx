import type { ReactNode } from 'react';
import { ROLE_LABELS } from '../../shared/rules';
import type { Person } from '../../shared/types';
import { LevelStar } from '../ui/LevelStar';
import { AwardIcons, PersonName, RoomBadge, TitleBadge, Words } from '../ui/PersonName';

interface Props {
  person: Person;
  /** Before the star, for a place in a ranking. */
  lead?: ReactNode;
  detail?: ReactNode;
  /** One short line, for long lists of people. */
  dense?: boolean;
  onOpen: (person: Person) => void;
  /** Set when pressing the row opens something under it. */
  expanded?: boolean;
  children?: ReactNode;
  /** Opens under the row. */
  below?: ReactNode;
}

export function PersonRow({ person, lead, detail, dense, onOpen, expanded, children, below }: Props) {
  return (
    <li className={below ? 'rounded-lg border border-line px-1' : undefined}>
      <div className="flex items-center gap-1 rounded-lg pe-1 hover:bg-raise">
        <button
          type="button"
          onClick={() => onOpen(person)}
          aria-expanded={expanded}
          className={`flex min-w-0 flex-1 items-center rounded-lg text-start focus-visible:-outline-offset-2 ${dense ? 'min-h-9 gap-2 px-1.5' : 'min-h-11 gap-2.5 px-2'}`}
        >
          {lead}
          <LevelStar person={person} online={person.online} className={dense ? 'size-7' : 'size-8'} />
          <span className={`min-w-0 flex-1 ${dense ? 'flex items-center justify-between gap-2' : ''}`}>
            <span className="flex min-w-0 items-center gap-1.5">
              <PersonName person={person} className={dense ? 'text-sm font-medium' : 'font-medium'} />
              <AwardIcons person={person} />
            </span>
            <span className={`flex min-w-0 items-center gap-1.5 text-xs text-soft ${dense ? 'max-w-[55%] shrink-0' : ''}`}>
              <span className="name-line">{typeof detail === 'string' ? <Words>{detail}</Words> : detail ?? ROLE_LABELS[person.role]}</span>
              <TitleBadge person={person} />
              <RoomBadge person={person} />
            </span>
          </span>
        </button>
        {children}
      </div>
      {below}
    </li>
  );
}

export const EmptyNote = ({ children }: { children: ReactNode }) => (
  <p className="px-3 py-6 text-sm leading-relaxed text-soft">{children}</p>
);
