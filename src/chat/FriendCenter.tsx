import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Search, UserPlus } from 'lucide-react';
import type { FoundPerson, FriendsResponse, Notice, Person } from '../../shared/types';
import { get, post } from '../lib/api';
import type { ChatEngine, ChatState } from '../lib/engine';
import { useData } from '../lib/useData';
import { ErrorLine, useAction } from '../ui/Dialog';
import { placeText } from './Directory';
import { Friends } from './Friends';
import { Notices } from './Notices';
import { EmptyNote, PersonRow } from './PersonRow';
import { TalkRequests } from './TalkRequests';

const Heading = ({ children }: { children: ReactNode }) => <h3 className="px-2 py-2 text-sm font-medium text-gold">{children}</h3>;

interface Props {
  engine: ChatEngine;
  state: ChatState;
  onPeer: (person: Person) => void;
  onProfile: (person: Person) => void;
  onNotice: (notice: Notice) => void;
}

/** Everything waiting for this person: who asks to talk, who asks for friendship, and then every notice. */
export function NoticeCenter({ engine, state, onPeer, onProfile, onNotice }: Props) {
  const talks = state.threads.filter((thread) => thread.request);
  return (
    <>
      {talks.length > 0 && (
        <section className="mb-3">
          <Heading>طلبات التحدث</Heading>
          <TalkRequests engine={engine} threads={talks} onPeer={onPeer} />
        </section>
      )}
      {state.friendRequests > 0 && (
        <Friends requestsOnly requests={state.friendRequests} active={state.activeFriends} engine={engine} onPeer={onPeer} onProfile={onProfile} />
      )}
      <Notices unread={state.notices + state.friendNotices} onRead={engine.poke} onOpen={onNotice} />
    </>
  );
}

/** Finds members by name, or offers those who are here now, with one press to ask. */
export function AddFriends({ engine, myId, onProfile }: { engine: ChatEngine; myId: string; onProfile: (person: Person) => void }) {
  const [text, setText] = useState('');
  const [wanted, setWanted] = useState('');
  const { busy, error, run } = useAction();
  const { data, error: failed } = useData<{ people: FoundPerson[] }>(wanted ? `search?q=${encodeURIComponent(wanted)}` : 'directory?list=online');
  const [mine, setMine] = useState<FriendsResponse | null>(null);

  const load = useCallback(async () => setMine(await get<FriendsResponse>('friends')), []);
  useEffect(() => void run(load), [load]);
  useEffect(() => {
    const timer = setTimeout(() => setWanted(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);

  const has = (people: Person[] | undefined, id: string) => people?.some((person) => person.id === id) ?? false;
  const found = data?.people.filter(({ person }) => person.id !== myId && person.role !== 'guest' && !has(mine?.friends, person.id));

  return (
    <>
      <div className="relative mb-2">
        <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="ابحث عن عضو بالاسم" aria-label="بحث عن عضو لإضافته" className="field !ps-9" />
      </div>
      <ErrorLine>{failed ?? error}</ErrorLine>
      {!wanted && <Heading>أعضاء متواجدون الآن</Heading>}
      {found?.length === 0 && <EmptyNote>{wanted ? 'لا عضو جديد بهذا الاسم. الزوار لا يُضافون إلى الأصدقاء.' : 'لا أعضاء جدد متواجدون الآن. ابحث بالاسم.'}</EmptyNote>}
      <ul>
        {mine &&
          found?.map((entry) => {
            const { person } = entry;
            const sent = has(mine.sent, person.id);
            return (
              <PersonRow key={person.id} person={person} detail={placeText(entry)} onOpen={onProfile}>
                <button
                  type="button"
                  disabled={busy || sent}
                  aria-label={sent ? `أُرسل الطلب إلى ${person.name}` : `إضافة ${person.name}`}
                  onClick={() =>
                    run(async () => {
                      await post('friends', { person: person.id, action: 'add' });
                      await load();
                      engine.poke();
                    })
                  }
                  className="btn btn-quiet !min-h-8 whitespace-nowrap !px-2.5 !py-1 text-sm"
                >
                  {!sent && <UserPlus className="size-4" />}
                  {sent ? 'أُرسل' : has(mine.received, person.id) ? 'قبول' : 'إضافة'}
                </button>
              </PersonRow>
            );
          })}
      </ul>
    </>
  );
}
