import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Clock, WifiOff, X } from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import { can } from '../../shared/permissions';
import { canRunRoom, canWriteIn, GUEST_HOURS, isStaff } from '../../shared/rules';
import { DEFAULT_ROOM_ID, roomLabel } from '../../shared/rooms';
import type { Me, Message, Person } from '../../shared/types';
import type { ChatEngine, ChatState, Toast } from '../lib/engine';
import { useVisibleViewport } from '../lib/viewport';
import { errorText, ApiError, get, post } from '../lib/api';
import { useClear } from '../lib/arabic';
import { untilText } from '../lib/dates';
import { display } from '../lib/display';
import { takeProfileLink } from '../lib/profileLink';
import { lockedText, sendable, silentText } from '../lib/sending';
import { useTextLook } from '../lib/textLook';
import { findRoom } from '../lib/rooms';
import { useApp } from '../lib/site';
import { Backdrop } from '../ui/Backdrop';
import { Toasts } from './Alerts';
import { BottomBar } from './BottomBar';
import { Composer } from './Composer';
import { EndingNotice } from './EndingNotice';
import { GiftLayer } from './GiftLayer';
import { RenameDialog } from './RenameDialog';
import { MessageList } from './MessageList';
import { NewsStrip } from './NewsStrip';
import { ProfileDialog } from './ProfileDialog';
import { QuickMenu, type QuickTarget } from './QuickMenu';
import { partsOf, PasswordGate, RoomCustomizeDialog } from './RoomCustomize';
import { ReportDialog } from './ReportDialog';
import { RoomList } from './RoomList';
import { Entrances, PinnedBar } from './RoomTop';
import { SettingsDialog, type SettingsTab } from './SettingsDialog';
import { SidePanel } from './SidePanel';
import type { StoryFocus } from './Stories';
import { TopBar } from './TopBar';
import { VoiceBox } from './VoiceBox';
import { allowedView, seesStories, type View } from './views';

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
  // Redraws every name on the screen when the reader changes how they look.
  useClear();
  useTextLook();
  const { name: appName } = useApp();
  const wide = useWide();
  const [drawer, setDrawer] = useState<'rooms' | 'panel' | null>(null);
  const [wanted, setWanted] = useState<View>('online');
  const [roomsFolded, setRoomsFolded] = useState(false);
  const [peer, setPeer] = useState<Person | null>(null);
  const [profile, setProfile] = useState<Person | null>(null);
  const [settings, setSettings] = useState<SettingsTab | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [styling, setStyling] = useState(false);
  const [storyFocus, setStoryFocus] = useState<StoryFocus | null>(null);
  const [quick, setQuick] = useState<QuickTarget | null>(null);
  const [reporting, setReporting] = useState<Person | null>(null);
  const [mention, setMention] = useState<{ key: number; name: string } | null>(null);

  const room = findRoom(state.roomId) ?? findRoom(DEFAULT_ROOM_ID)!;
  const view = allowedView(wanted, me, room.id);
  const unread = state.threads.reduce((sum, thread) => sum + (thread.request ? 0 : thread.unread), 0);
  const writes = canWriteIn(me, room);
  const voiced = display().features.voice || me.role === 'owner';
  const parts = partsOf(me, room);
  const online = Object.values(state.counts).reduce((sum, count) => sum + count, 0);

  useEffect(() => {
    document.title = `${unread ? `(${unread}) ` : ''}${room.name} — ${appName}`;
  }, [room.name, unread, appName]);

  // A conversation is only read while it is on screen, so its messages stay unread behind a closed drawer.
  const visiblePeer = wide || drawer === 'panel' ? peer : null;
  useEffect(() => engine.openThread(visiblePeer), [engine, visiblePeer]);

  useEffect(() => {
    if (!state.notice) return;
    const timer = setTimeout(() => engine.notify(null), 5000);
    return () => clearTimeout(timer);
  }, [engine, state.notice]);

  useEffect(() => {
    const no = takeProfileLink();
    if (!no) return;
    get<{ person: Person }>(`account?no=${no}`)
      .then(({ person }) => setProfile(person))
      .catch((cause) => engine.notify(cause instanceof ApiError && cause.code === 'not_found' ? 'لا يوجد حساب بهذا الرقم.' : errorText(cause)));
  }, [engine]);

  function openView(next: View) {
    // On a phone the button of the open panel closes it.
    if (!wide && drawer === 'panel' && !peer && !profile && next === view) return setDrawer(null);
    show(next);
  }

  function show(next: View) {
    setPeer(null);
    setProfile(null);
    setStoryFocus(null);
    setWanted(next);
    setDrawer('panel');
  }

  /** The story wall, scrolled to one person's story. */
  function openStory({ id }: { id: string }) {
    show('stories');
    setStoryFocus({ key: Date.now(), personId: id });
  }

  function message(person: Person) {
    setProfile(null);
    setSettings(null);
    setWanted(state.threads.some((thread) => thread.request && thread.person.id === person.id) ? 'notices' : 'private');
    setPeer(person);
    setDrawer('panel');
  }

  const openProfile = (person: Person) => {
    setSettings(null);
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
    if (kind === 'request') openView('notices');
    else if (kind === 'comment') openStory(me);
    else if (kind === 'story' && person && seesStories(me)) openStory(person);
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
      {/* An open list keeps the bar above it, except where the keyboard leaves room for little else. */}
      <div className={!wide && drawer ? 'short:hidden' : undefined}>
        <TopBar
          state={state}
          me={me}
          room={room}
          unread={unread}
          notices={state.notices + state.friendNotices + state.friendRequests + state.threads.filter((thread) => thread.request).length}
          voiceOpen={voiced ? voiceOpen : null}
          onVoice={() => {
            // On a phone an open list would cover the voice.
            if (!wide && drawer) setDrawer(null);
            setVoiceOpen(!voiceOpen || (!wide && drawer !== null));
          }}
          onView={openView}
          onProfile={() => openProfile(me)}
          onLeave={onLeave}
        />
      </div>
      {/* The drawers cover everything between the two bars, which stay in reach. */}
      <div className="relative flex min-h-0 flex-1 flex-col">
      <NewsStrip news={state.latestNews} count={state.news} onOpen={() => show('news')} />
      <EndingNotice me={me} />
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
            <h2 className="text-base font-bold text-gold">الغرف</h2>
            <button type="button" onClick={() => setDrawer(null)} aria-label="إغلاق قائمة الغرف" className="icon-btn">
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <RoomList
              rooms={state.rooms}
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
          {voiced && (
            <VoiceBox
              key={`voice-${room.id}`}
              me={me}
              room={room}
              count={state.voice}
              muted={state.mutedUntil !== null}
              shown={voiceOpen}
              open={state.roomReady && !state.kickedUntil && !state.passwordNeeded}
              onPerson={openProfile}
            />
          )}
          <PinnedBar message={state.pinned} onUnpin={canRunRoom(me, room.id) ? () => pin(null) : undefined} />
          <Entrances entrances={state.entrances} />
          <GiftLayer key={`gifts-${room.id}`} messages={state.messages} ready={state.roomReady} />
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
              state.mutedUntil || state.kickedUntil || state.passwordNeeded || !writes
                ? undefined
                : ({ name }) => setMention((last) => ({ key: (last?.key ?? 0) + 1, name }))
            }
            empty={state.passwordNeeded ? `${roomLabel(room)} مقفلة بكلمة سر. اكتبها في الأسفل لتدخل، أو اختر غرفة أخرى.` : state.kickedUntil ? `أُخرجت من ${roomLabel(room)} حتى ${untilText(state.kickedUntil)}. بقية الغرف مفتوحة لك.` : `لا رسائل في ${roomLabel(room)} بعد. ابدأ أنت بالسلام.`}
            system={state.system?.peerId === null && state.system.roomId === room.id ? state.system : null}
            onPerson={openProfile}
            onPicture={(person, box) => setQuick({ person, box })}
            onSignUp={() => onLeave('signUp')}
          />
          {state.passwordNeeded ? (
            <PasswordGate key={room.id} engine={engine} room={room} />
          ) : state.mutedUntil || state.kickedUntil || !writes ? (
            <div className="shrink-0 border-t border-line bg-deep px-4 py-2">
              <p role="status" className="text-sm text-soft">
                {state.kickedUntil
                  ? 'اختر غرفة أخرى لتكتب فيها.'
                  : state.mutedUntil
                    ? `أنت مكتوم في ${roomLabel(room)} حتى ${untilText(state.mutedUntil)}. يمكنك القراءة هنا والكتابة في بقية الغرف.`
                    : silentText(me, room.locked)}
              </p>
            </div>
          ) : (
            <Composer
              placeholder={`اكتب في ${room.name}`}
              onText={(text) => engine.send(null, { text })}
              returned={state.returned?.peerId === null ? state.returned : null}
              onReturned={engine.takeReturned}
              people={state.people.filter(({ id }) => id !== me.id)}
              mention={mention}
              media={{
                ...sendable(me, 'room'),
                joined: true,
                onLocked: () => engine.tell(null, lockedText(me, 'room')),
                onFile: (file, kind) => engine.send(null, { file, kind }),
              }}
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
              if (notice.kind === 'comment') openStory(me);
              else if (notice.kind === 'story' && notice.actor) openStory(notice.actor);
              else if (notice.kind === 'mention' && notice.roomId) openRoom(notice.roomId);
              else if (notice.actor) openProfile(notice.actor);
            }}
            storyFocus={storyFocus}
            onEdit={() => setSettings('account')}
            onView={openView}
            onClose={() => setDrawer(null)}
            onSignUp={() => onLeave('signUp')}
            onAccepted={() => setWanted('private')}
            profileOpen={profile !== null}
          />
        </Drawer>
      </div>

      </div>

      <BottomBar
        online={online}
        waiting={isStaff(me.role) ? state.openReports + state.openContacts : 0}
        friends={can(me, 'friends')}
        radio={display().features.radio || me.role === 'owner'}
        optionsOpen={settings !== null}
        roomsOpen={wide ? !roomsFolded : drawer === 'rooms'}
        friendsOpen={(wide || drawer === 'panel') && !peer && view === 'friends'}
        onlineOpen={(wide || drawer === 'panel') && !peer && view === 'online'}
        onOptions={() => setSettings('general')}
        onRooms={() => (wide ? setRoomsFolded(!roomsFolded) : setDrawer(drawer === 'rooms' ? null : 'rooms'))}
        onFriends={() => openView('friends')}
        onOnline={() => openView('online')}
      />

      {state.notice && (
        <p role="alert" className="absolute inset-x-4 bottom-36 z-50 mx-auto max-w-sm animate-rise rounded-xl border border-gold/50 bg-raise px-4 py-3 text-center text-sm">
          {state.notice}
        </p>
      )}

      {quick && (
        <QuickMenu
          target={quick}
          onClose={() => setQuick(null)}
          onMessage={() => message(quick.person)}
          onProfile={() => openProfile(quick.person)}
          onReport={() => setReporting(quick.person)}
        />
      )}
      {reporting && <ReportDialog person={reporting} room={room} onClose={() => setReporting(null)} />}
      {renaming && <RenameDialog engine={engine} me={me} onClose={() => setRenaming(false)} />}
      {/* Switching the last part off in the matrix closes this at once. */}
      {styling && parts.length > 0 && <RoomCustomizeDialog engine={engine} room={room} look={state.look} parts={parts} onClose={() => setStyling(false)} />}
      {settings && (
        <SettingsDialog
          engine={engine}
          me={me}
          tab={settings}
          waiting={state.openReports + state.openContacts}
          onTab={setSettings}
          onClose={() => setSettings(null)}
          onProfile={openProfile}
          onRename={() => {
            setSettings(null);
            setRenaming(true);
          }}
          onStyle={parts.length > 0 ? () => {
            setSettings(null);
            setStyling(true);
          } : undefined}
          onRoom={canRunRoom(me, room.id) ? () => {
            setSettings(null);
            show('room');
          } : undefined}
          onAdmin={isStaff(me.role) ? () => {
            setSettings(null);
            show('admin');
          } : undefined}
          onLeave={onLeave}
        />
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
          onStory={openStory}
          onEdit={() => {
            setProfile(null);
            setSettings('account');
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
        {display().guestsExpire ? `اسمك مؤقت، ويُحذف مع رسائلك بعد ${GUEST_HOURS / 24} أيام من آخر زيارة.` : 'اسمك مؤقت، ويبقى على هذا المتصفح فقط.'}{' '}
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
        className={`absolute inset-y-0 z-40 flex flex-col bg-deep transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0 lg:transition-none ${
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
