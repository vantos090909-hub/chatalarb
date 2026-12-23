import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Clock, WifiOff, X } from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import { canPostRoomMedia, canRunRoom, GUEST_HOURS } from '../../shared/rules';
import { DEFAULT_ROOM_ID, findRoom, roomLabel } from '../../shared/rooms';
import type { Me, Message, Person } from '../../shared/types';
import type { ChatEngine, ChatState, Toast } from '../lib/engine';
import { useVisibleViewport } from '../lib/viewport';
import { errorText, ApiError, post } from '../lib/api';
import { untilText } from '../lib/dates';
import { Backdrop } from '../ui/Backdrop';
import { AnnouncementBanner, Toasts } from './Alerts';
import { BottomBar } from './BottomBar';
import { Composer } from './Composer';
import { RoomLookDialog } from './LookEditor';
import { RenameDialog } from './MemberBar';
import { MessageList } from './MessageList';
import { ProfileDialog } from './ProfileDialog';
import { RadioPlayer } from './RadioPlayer';
import { RoomList } from './RoomList';
import { Entrances, PinnedBar, StarsBar } from './RoomTop';
import { SettingsDialog } from './SettingsDialog';
import { SidePanel } from './SidePanel';
import { TopBar } from './TopBar';
import { allowedView, type View } from './views';

interface Props {
  engine: ChatEngine;
  state: ChatState;
  me: Me;
  onLeave: (next: EntryOption | null) => void;
}

/** Tailwind's lg breakpoint: from here on, rooms and the side panel stay on screen. */
const WIDE = '(min-width: 64rem)';

function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const query = matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

export function ChatScreen({ engine, state, me, onLeave }: Props) {
  useVisibleViewport();
  const wide = useWide();
  const [drawer, setDrawer] = useState<'rooms' | 'panel' | null>(null);
  const [wanted, setWanted] = useState<View>('online');
  const [roomsFolded, setRoomsFolded] = useState(false);
  const [peer, setPeer] = useState<Person | null>(null);
  const [profile, setProfile] = useState<Person | null>(null);
  const [settings, setSettings] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [styling, setStyling] = useState(false);
  const [mention, setMention] = useState<{ key: number; name: string } | null>(null);

  const room = findRoom(state.roomId) ?? findRoom(DEFAULT_ROOM_ID)!;
  const view = allowedView(wanted, me, room.id);
  const unread = state.threads.reduce((sum, thread) => sum + (thread.request ? 0 : thread.unread), 0);
  const online = Object.values(state.counts).reduce((sum, count) => sum + count, 0);

  useEffect(() => {
    document.title = `${unread ? `(${unread}) ` : ''}${room.name} — شات العرب`;
  }, [room.name, unread]);

  // A conversation is only read while it is on screen, so its messages stay unread behind a closed drawer.
  const visiblePeer = wide || drawer === 'panel' ? peer : null;
  useEffect(() => engine.openThread(visiblePeer), [engine, visiblePeer]);

  useEffect(() => {
    if (!state.notice) return;
    const timer = setTimeout(() => engine.notify(null), 5000);
    return () => clearTimeout(timer);
  }, [engine, state.notice]);

  function openView(next: View) {
    setPeer(null);
    setProfile(null);
    setWanted(next);
    setDrawer('panel');
  }

  function message(person: Person) {
    setProfile(null);
    setSettings(false);
    setWanted(state.threads.some((thread) => thread.request && thread.person.id === person.id) ? 'requests' : 'private');
    setPeer(person);
    setDrawer('panel');
  }

  const openProfile = (person: Person) => {
    setSettings(false);
    setProfile(person);
  };

  const pin = (message: Message | null) =>
    void post('room/pin', { room: room.id, message: message && message.id })
      .then(engine.poke)
      .catch((cause) => engine.notify(errorText(cause)));

  function openRoom(id: string) {
    engine.openRoom(id);
    setDrawer(null);
  }

  function openToast({ id, kind, person, roomId }: Toast) {
    engine.dismissToast(id);
    if (kind === 'request') openView('friendRequests');
    else if (kind === 'notice') openView('notices');
    else if (kind === 'mention' && roomId) {
      setProfile(null);
      openRoom(roomId);
    } else if ((kind === 'message' || kind === 'talk') && person) message(person);
    else if (person) openProfile(person);
  }

  return (
    <div className="app-frame flex flex-col bg-night">
      <div className="shrink-0 bg-deep pt-[env(safe-area-inset-top)]" />
      <AnnouncementBanner announcement={state.announcement} />
      <TopBar
        state={state}
        me={me}
        room={room}
        online={online}
        unread={unread}
        onView={openView}
        onRename={() => setRenaming(true)}
        onProfile={() => openProfile(me)}
        onSettings={() => setSettings(true)}
        onLeave={onLeave}
      />
      {me.role === 'guest' && <GuestNotice onSignUp={() => onLeave('signUp')} />}

      <Toasts toasts={state.toasts} onOpen={openToast} onDismiss={engine.dismissToast} />

      {!state.connected && (
        <p role="status" className="flex shrink-0 items-center justify-center gap-2 bg-gold-deep px-3 py-1.5 text-sm text-gold">
          <WifiOff className="size-4" />
          انقطع الاتصال. تُعاد المحاولة تلقائياً.
        </p>
      )}

      <div className="flex min-h-0 flex-1">
        <Drawer side="start" label="قائمة الغرف" open={drawer === 'rooms'} wide={wide} folded={roomsFolded} onClose={() => setDrawer(null)}>
          <div className="flex items-center justify-between border-b border-line ps-4 lg:hidden">
            <h2 className="font-kufi text-xl text-gold">الغرف</h2>
            <button type="button" onClick={() => setDrawer(null)} aria-label="إغلاق قائمة الغرف" className="icon-btn">
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <RoomList
              roomId={room.id}
              me={me}
              counts={state.counts}
              onOpen={openRoom}
              onLocked={() => engine.notify(errorText(new ApiError('vip_only')))}
            />
          </div>
        </Drawer>

        <main className="lattice flex min-w-0 flex-1 flex-col">
          <Backdrop look={state.look} />
          <StarsBar stars={state.stars} onPerson={openProfile} />
          <PinnedBar message={state.pinned} onUnpin={canRunRoom(me, room.id) ? () => pin(null) : undefined} />
          <Entrances entrances={state.entrances} />
          <MessageList
            key={room.id}
            engine={engine}
            me={me}
            messages={state.messages}
            outgoing={state.outgoing.filter((item) => item.message.roomId === room.id)}
            ready={state.roomReady}
            roomId={room.id}
            onPin={pin}
            onMention={
              state.mutedUntil || state.kickedUntil
                ? undefined
                : ({ name }) => setMention((last) => ({ key: (last?.key ?? 0) + 1, name }))
            }
            empty={state.kickedUntil ? `أُخرجت من ${roomLabel(room)} حتى ${untilText(state.kickedUntil)}. بقية الغرف مفتوحة لك.` : `لا رسائل في ${roomLabel(room)} بعد. ابدأ أنت بالسلام.`}
            onPerson={openProfile}
          />
          {state.mutedUntil || state.kickedUntil ? (
            <div className="relative flex shrink-0 items-center gap-2 border-t border-line bg-deep py-2 pe-2 ps-4">
              <p role="status" className="flex-1 text-sm text-soft">
                {state.kickedUntil
                  ? 'اختر غرفة أخرى لتكتب فيها.'
                  : `أنت مكتوم في ${roomLabel(room)} حتى ${untilText(state.mutedUntil!)}. يمكنك القراءة هنا والكتابة في بقية الغرف.`}
              </p>
              <RadioPlayer />
            </div>
          ) : (
            <Composer
              placeholder={`اكتب في ${room.name}`}
              onText={(text) => engine.send(null, { text })}
              returned={state.returned?.peerId === null ? state.returned : null}
              onReturned={engine.takeReturned}
              people={state.people.filter(({ id }) => id !== me.id)}
              mention={mention}
              end={<RadioPlayer />}
              media={
                canPostRoomMedia(me)
                  ? { attach: ['image'], voice: true, onFile: (file, kind) => engine.send(null, { file, kind }) }
                  : undefined
              }
            />
          )}
        </main>

        <Drawer side="end" label="اللوحة الجانبية" open={drawer === 'panel'} wide={wide} onClose={() => setDrawer(null)}>
          <SidePanel
            engine={engine}
            state={state}
            me={me}
            room={room}
            online={online}
            view={view}
            peer={peer}
            onPeer={(person) => (person ? message(person) : setPeer(null))}
            onProfile={openProfile}
            onNotice={(notice) => {
              if (notice.kind === 'mention' && notice.roomId) openRoom(notice.roomId);
              else if (notice.actor) openProfile(notice.actor);
            }}
            onLook={() => setStyling(true)}
            onClose={() => setDrawer(null)}
            onSignUp={() => onLeave('signUp')}
            onAccepted={() => setWanted('private')}
            profileOpen={profile !== null}
          />
        </Drawer>
      </div>

      <BottomBar
        engine={engine}
        state={state}
        me={me}
        online={online}
        view={(wide || drawer === 'panel') && !peer ? view : null}
        roomsOpen={wide ? !roomsFolded : drawer === 'rooms'}
        onRooms={() => (wide ? setRoomsFolded(!roomsFolded) : setDrawer('rooms'))}
        onView={openView}
        onProfile={() => openProfile(me)}
        onRename={() => setRenaming(true)}
        onLook={() => setStyling(true)}
        onSettings={() => setSettings(true)}
        onLeave={onLeave}
      />

      {state.notice && (
        <p role="alert" className="absolute inset-x-4 bottom-36 z-50 mx-auto max-w-sm animate-rise rounded-xl border border-gold/50 bg-raise px-4 py-3 text-center text-sm">
          {state.notice}
        </p>
      )}

      {renaming && <RenameDialog engine={engine} me={me} onClose={() => setRenaming(false)} />}
      {styling && <RoomLookDialog engine={engine} room={room} look={state.look} onClose={() => setStyling(false)} />}
      {settings && (
        <SettingsDialog engine={engine} me={me} onClose={() => setSettings(false)} onProfile={openProfile} onLeave={onLeave} />
      )}
      {profile && (
        <ProfileDialog
          key={profile.id}
          engine={engine}
          me={me}
          person={profile}
          room={room}
          onClose={() => setProfile(null)}
          onMessage={message}
          onProfile={openProfile}
          onEdit={() => {
            setProfile(null);
            setSettings(true);
          }}
        />
      )}
    </div>
  );
}

/** Shown once per visit: a guest should know at the door that the name does not last. */
function GuestNotice({ onSignUp }: { onSignUp: () => void }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div role="note" className="flex shrink-0 items-start gap-2.5 border-b border-gold/40 bg-gold-deep/60 ps-3 text-sm leading-relaxed short:hidden">
      <Clock aria-hidden="true" className="mt-3 size-4 shrink-0 text-gold" />
      <p className="flex-1 py-2">
        اسمك مؤقت، ويُحذف مع رسائلك بعد {GUEST_HOURS / 24} أيام من آخر زيارة.{' '}
        <button type="button" onClick={onSignUp} className="font-bold text-gold underline underline-offset-4">
          أنشئ حساباً
        </button>{' '}
        ليبقى محفوظاً دائماً.
      </p>
      <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق تنبيه الزائر" className="icon-btn !h-10">
        <X className="size-4" />
      </button>
    </div>
  );
}

interface DrawerProps {
  side: 'start' | 'end';
  label: string;
  open: boolean;
  wide: boolean;
  /** Hides the column on wide screens too. */
  folded?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** A fixed column on wide screens, a sliding panel on phones. */
function Drawer({ side, label, open, wide, folded, onClose, children }: DrawerProps) {
  const ref = useRef<HTMLElement>(null);
  const hidden = !wide && !open;

  // React 18 has no inert prop. Without it, Tab would reach the off-screen drawer.
  useEffect(() => {
    ref.current?.toggleAttribute('inert', hidden);
  }, [hidden]);

  useEffect(() => {
    if (wide || !open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onClose();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [wide, open, onClose]);

  const start = side === 'start';
  return (
    <>
      {open && !wide && <div onClick={onClose} className="absolute inset-0 z-30 bg-night/75" />}
      <aside
        ref={ref}
        aria-label={label}
        className={`absolute inset-y-0 z-40 flex flex-col bg-deep pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 lg:py-0 lg:transition-none ${
          start
            ? 'start-0 w-[19rem] max-w-[86%] border-e border-line lg:w-72'
            : 'end-0 w-full border-s border-line sm:w-96 lg:w-[22rem]'
        } ${hidden ? (start ? 'translate-x-full' : '-translate-x-full') : 'translate-x-0'} ${folded ? 'lg:hidden' : ''}`}
      >
        {children}
      </aside>
    </>
  );
}
