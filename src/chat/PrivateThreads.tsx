import { useState } from 'react';
import type { Person, Thread } from '../../shared/types';
import { Badge } from '../ui/Badge';
import { EmptyNote, PersonRow } from './PersonRow';

const TABS = [
  { id: 'all', label: 'الكل' },
  { id: 'male', label: 'ذكور' },
  { id: 'female', label: 'إناث' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const NOBODY = { male: 'لا محادثات مع ذكور.', female: 'لا محادثات مع إناث.' };

/** Private conversations, together or by gender, each tab with what is unread in it. People who did not say are under all. */
export function PrivateThreads({ threads, empty, onPeer }: { threads: Thread[]; empty: string; onPeer: (person: Person) => void }) {
  const [tab, setTab] = useState<Tab>('all');
  const within = (id: Tab) => (id === 'all' ? threads : threads.filter(({ person }) => person.gender === id));
  const shown = within(tab);
  return (
    <>
      <div role="group" aria-label="تصفية الرسائل" className="sticky -top-1.5 z-10 -mx-1.5 mb-1.5 grid grid-cols-3 gap-1 border-b border-line bg-deep p-1.5">
        {TABS.map(({ id, label }) => {
          const unread = within(id).reduce((sum, thread) => sum + thread.unread, 0);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              aria-label={unread ? `${label}، ${unread} غير مقروءة` : label}
              onClick={() => setTab(id)}
              className={`flex min-h-9 items-center justify-center gap-1.5 rounded-full border text-sm ${tab === id ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'}`}
            >
              {label}
              {unread > 0 && <Badge urgent count={unread} />}
            </button>
          );
        })}
      </div>
      {shown.length === 0 && <EmptyNote>{tab === 'all' || threads.length === 0 ? empty : NOBODY[tab]}</EmptyNote>}
      <ul>
        {shown.map(({ person, unread, preview }) => (
          <PersonRow key={person.id} person={person} detail={preview || 'لا رسائل'} onOpen={onPeer}>
            {unread > 0 && <Badge urgent count={unread} />}
          </PersonRow>
        ))}
      </ul>
    </>
  );
}
