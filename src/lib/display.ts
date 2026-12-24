import { displayOf, readPolicy, type Display } from '../../shared/permissions';
import type { Person } from '../../shared/types';

let current: Display = displayOf(readPolicy(null));

/** What the owner switched on, as the server last sent it. The engine keeps it current and redraws the screen when it changes. */
export const display = () => current;
export const setDisplay = (next: Display) => {
  current = next;
};

/** The colour to write someone's name or messages in. The owner's never depends on the matrix. */
export const colorOf = (person: Pick<Person, 'role'>, color: string | null): string | null =>
  current.colors || person.role === 'owner' ? color : null;
