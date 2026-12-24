import { X } from 'lucide-react';
import { roomLabel, type Room } from '../../shared/rooms';
import type { Me, Notice, Person } from '../../shared/types';
import type { ChatEngine, ChatState } from '../lib/engine';
import { AdminPanel, ContactInbox } from './AdminPanel';
import { Conversation } from './Conversation';
import { OnlineList, Ranking } from './Directory';
import { Friends } from './Friends';
import { AddFriends, NoticeCenter } from './FriendCenter';
import { ContactForm, Perks, Privacy } from './InfoViews';
import { News } from './News';
import { PeopleSearch } from './PeopleSearch';
import { PrivateThreads } from './PrivateThreads';
import { RoomPanel } from './RoomPanel';
import { Stars } from './RoomTop';
import { Stories, type StoryFocus } from './Stories';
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
  storyFocus: StoryFocus | null;
  /** Opens the reader's own profile settings, where stories are written. */
  onEdit: () => void;
  onClose: () => void;
  onSignUp: () => void;
  onAccepted: () => void;
  onView: (view: View) => void;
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
      <header className="flex min-h-10 shrink-0 items-center border-b border-line ps-4">
        <h2 className="flex-1 truncate text-base font-bold text-gold">{view === 'room' ? roomLabel(room) : VIEWS[view]}</h2>
        <button type="button" onClick={onClose} aria-label="إغلاق اللوحة" className="icon-btn lg:hidden">
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        <Content {...props} />
      </div>
    </section>
  );
}

function Content({ onView, engine, state, me, room, online, view, onPeer, onProfile, onNotice, storyFocus, onEdit, profileOpen }: Props) {
  switch (view) {
    case 'private':
      return (
        <PrivateThreads
          threads={state.threads.filter((thread) => !thread.request)}
          empty={me.dmClosed ? 'الخاص مغلق عندك، فلا تصلك رسائل خاصة. افتحه من الخيارات.' : 'لا محادثات خاصة بعد. اضغط على صورة أي شخص في الغرفة لتراسله.'}
          onPeer={onPeer}
        />
      );
    case 'stories':
      return (
        <Stories
          me={me}
          version={`${state.notices}-${state.activeFriends.map(({ storyAt }) => storyAt).join()}`}
          focus={storyFocus}
          onProfile={onProfile}
          onEdit={onEdit}
        />
      );
    case 'notices':
      return <NoticeCenter engine={engine} state={state} onPeer={onPeer} onProfile={onProfile} onNotice={onNotice} />;
    case 'addFriends':
      return <AddFriends engine={engine} myId={me.id} onProfile={onProfile} />;
    case 'friends':
      return (
        <Friends
          requests={state.friendRequests}
          active={state.activeFriends}
          engine={engine}
          onPeer={onPeer}
          onProfile={onProfile}
        />
      );
    case 'online':
      return (
        <PeopleSearch key="online" onProfile={onProfile}>
          <OnlineList me={me} room={room} people={state.people} online={online} onProfile={onProfile} onVip={() => onView('vip')} />
        </PeopleSearch>
      );
    case 'search':
      return <PeopleSearch key="search" onProfile={onProfile} />;
    case 'vip':
      return <Ranking key="vip" list="vip" onProfile={onProfile} />;
    case 'rich':
      return (
        <>
          {state.stars.length > 0 && <Stars stars={state.stars} onPerson={onProfile} />}
          <Ranking key="rich" list="rich" onProfile={onProfile} />
        </>
      );
    case 'news':
      return <News engine={engine} me={me} room={room} latest={state.latestNews?.id ?? null} />;
    case 'contact':
      return me.role === 'owner' ? <ContactInbox engine={engine} count={state.openContacts} onProfile={onProfile} /> : <ContactForm />;
    case 'perks':
      return <Perks />;
    case 'privacy':
      return <Privacy />;
    case 'room':
      return <RoomPanel key={room.id} engine={engine} me={me} room={room} onProfile={onProfile} look={state.look} paused={profileOpen} />;
    case 'admin':
      return <AdminPanel engine={engine} state={state} me={me} room={room} onProfile={onProfile} paused={profileOpen} />;
  }
}
