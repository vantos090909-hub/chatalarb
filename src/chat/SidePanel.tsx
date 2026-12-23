import { X } from 'lucide-react';
import { roomLabel, type Room } from '../../shared/rooms';
import type { Me, Notice, Person, Thread } from '../../shared/types';
import type { ChatEngine, ChatState } from '../lib/engine';
import { Badge } from '../ui/Badge';
import { AdminPanel, ContactInbox } from './AdminPanel';
import { Conversation } from './Conversation';
import { OnlineList, Ranking } from './Directory';
import { Friends } from './Friends';
import { ContactForm, News, Perks, Privacy } from './InfoViews';
import { Notices } from './Notices';
import { PeopleSearch } from './PeopleSearch';
import { EmptyNote, PersonRow } from './PersonRow';
import { RoomPanel } from './RoomPanel';
import { VIEWS, type View } from './views';

interface Props {
  engine: ChatEngine;
  state: ChatState;
  me: Me;
  room: Room;
  online: number;
  view: View;
  /** The conversation on screen, if any. */
  peer: Person | null;
  onPeer: (person: Person | null) => void;
  onProfile: (person: Person) => void;
  onNotice: (notice: Notice) => void;
  onClose: () => void;
  onSignUp: () => void;
  onAccepted: () => void;
  onLook: () => void;
  /** True while a profile is open; lists reload when it closes, since points or rank may have changed. */
  profileOpen: boolean;
}

export function SidePanel(props: Props) {
  const { engine, state, me, room, view, peer, onPeer, onProfile, onClose, onSignUp, onAccepted } = props;
  if (peer) {
    return (
      <Conversation key={peer.id} engine={engine} state={state} me={me} person={peer} onBack={() => onPeer(null)} onProfile={onProfile} onSignUp={onSignUp} onAccepted={onAccepted} />
    );
  }
  return (
    <section aria-label={VIEWS[view]} className="flex h-full min-h-0 flex-col">
      <header className="flex min-h-12 shrink-0 items-center border-b border-line ps-4">
        <h2 className="flex-1 truncate font-kufi text-xl text-gold">{view === 'room' ? roomLabel(room) : VIEWS[view]}</h2>
        <button type="button" onClick={onClose} aria-label="إغلاق اللوحة" className="icon-btn lg:hidden">
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        <Content {...props} />
      </div>
    </section>
  );
}

function Content({ engine, state, me, room, online, view, onPeer, onProfile, onNotice, onLook, profileOpen }: Props) {
  switch (view) {
    case 'private':
      return (
        <Threads
          threads={state.threads.filter((thread) => !thread.request)}
          empty={me.dmClosed ? 'الخاص مغلق عندك، فلا تصلك رسائل خاصة. افتحه من الخيارات.' : 'لا محادثات خاصة بعد. اضغط على نجمة أي شخص في الغرفة لتراسله.'}
          onPeer={onPeer}
        />
      );
    case 'requests':
      return (
        <Threads
          threads={state.threads.filter((thread) => thread.request)}
          empty="لا طلبات الآن. حين يراسلك شخص ليس من أصدقائك لأول مرة، يظهر طلبه هنا لتقبله أو ترفضه."
          onPeer={onPeer}
        />
      );
    case 'notices':
      return <Notices unread={state.notices} onRead={engine.poke} onOpen={onNotice} />;
    case 'friends':
    case 'friendRequests':
      return (
        <Friends
          requestsOnly={view === 'friendRequests'}
          requests={state.friendRequests}
          active={state.activeFriends}
          engine={engine}
          onPeer={onPeer}
          onProfile={onProfile}
        />
      );
    case 'online':
      return <OnlineList me={me} room={room} people={state.people} online={online} onProfile={onProfile} />;
    case 'search':
      return <PeopleSearch onProfile={onProfile} />;
    case 'vip':
    case 'rich':
      return <Ranking key={view} list={view} onProfile={onProfile} />;
    case 'news':
      return <News current={state.announcement?.id ?? null} />;
    case 'contact':
      return me.role === 'owner' ? <ContactInbox engine={engine} count={state.openContacts} onProfile={onProfile} /> : <ContactForm />;
    case 'perks':
      return <Perks />;
    case 'privacy':
      return <Privacy />;
    case 'room':
      return <RoomPanel key={room.id} engine={engine} me={me} room={room} onProfile={onProfile} onLook={onLook} paused={profileOpen} />;
    case 'admin':
      return <AdminPanel engine={engine} state={state} me={me} onProfile={onProfile} paused={profileOpen} />;
  }
}

function Threads({ threads, empty, onPeer }: { threads: Thread[]; empty: string; onPeer: (person: Person) => void }) {
  if (threads.length === 0) return <EmptyNote>{empty}</EmptyNote>;
  return (
    <ul>
      {threads.map(({ person, unread, preview }) => (
        <PersonRow key={person.id} person={person} detail={preview || 'لا رسائل'} onOpen={onPeer}>
          {unread > 0 && <Badge count={unread} />}
        </PersonRow>
      ))}
    </ul>
  );
}
