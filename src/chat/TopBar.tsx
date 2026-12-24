import { useState } from 'react';
import { AudioLines, Bell, Menu, MessageCircle } from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import type { Room } from '../../shared/rooms';
import type { Me } from '../../shared/types';
import type { ChatState } from '../lib/engine';
import { useApp } from '../lib/site';
import { Badge } from '../ui/Badge';
import { MainMenu } from './MainMenu';
import type { View } from './views';

interface Props {
  state: ChatState;
  me: Me;
  room: Room;
  /** Private messages not read yet. */
  unread: number;
  /** Notices of every kind, and requests waiting for an answer. */
  notices: number;
  /** null where the live voice is switched off. */
  voiceOpen: boolean | null;
  onVoice: () => void;
  onView: (view: View) => void;
  onProfile: () => void;
  onLeave: (next: EntryOption | null) => void;
}

/**
 * The menu alone on the right; on the left a second bar with the messages, notices and the live voice.
 * The labels follow the room there is: large text on a narrow phone shortens them, then leaves the icons alone.
 */
export function TopBar({ state, me, room, unread, notices, voiceOpen, onVoice, onView, onProfile, onLeave }: Props) {
  const { name } = useApp();
  const [menu, setMenu] = useState(false);
  const tab = 'flex h-10 min-w-10 shrink-0 flex-col items-center justify-center rounded-xl px-1 text-tiny leading-tight whitespace-nowrap focus-visible:-outline-offset-2 @min-[20rem]:min-w-14 @min-[20rem]:px-1.5 sm:min-w-20 sm:text-xs';
  const second = `${tab} bg-raise/60 hover:bg-raise`;
  const words = 'hidden @min-[16rem]:inline';
  const counted = (view: View, label: string, title: string, Icon: typeof Bell, count: number) => (
    <button
      type="button"
      title={title}
      onClick={() => onView(view)}
      aria-label={count ? `${title}، ${count} جديد` : title}
      className={`${second} ${count ? 'text-gold' : 'text-soft'}`}
    >
      <span className="relative">
        <Icon aria-hidden="true" className="size-5.5" />
        {count > 0 && <span className="absolute -top-1 start-3 leading-none"><Badge urgent count={count} /></span>}
      </span>
      <span className={words}>{label}</span>
    </button>
  );
  const { people, speakers } = state.voice;

  return (
    <header className="relative shrink-0 border-b border-line bg-deep">
      <h1 className="sr-only">{room.name}</h1>
      <div className="@container">
        <div className="flex h-14 items-center gap-2.5 px-2 sm:gap-4 sm:px-4">
          <button
            type="button"
            title="القائمة"
            onClick={() => setMenu(true)}
            aria-expanded={menu}
            aria-label={state.news ? `القائمة، ${state.news} جديد` : 'القائمة'}
            className={`${tab} border border-gold/60 bg-gold-deep font-bold text-gold hover:border-gold`}
          >
            <span className="relative">
              <Menu aria-hidden="true" strokeWidth={2.5} className="size-5.5" />
              {state.news > 0 && <span className="absolute -top-1 start-3 leading-none"><Badge urgent count={state.news} /></span>}
            </span>
            <span className={words}>القائمة</span>
          </button>
          <p className="hidden min-w-0 flex-1 truncate text-center font-kufi text-2xl leading-normal text-gold md:block">{name}</p>
          <div role="group" aria-label="الرسائل والإشعارات والبث" className="ms-auto flex shrink-0 items-center gap-1.5 @min-[20rem]:gap-2.5 sm:gap-4">
            {counted('private', 'الرسائل', 'الرسائل الخاصة', MessageCircle, unread)}
            {counted('notices', 'الإشعارات', 'الإشعارات', Bell, notices)}
            {voiceOpen !== null && (
              <button
                type="button"
                aria-pressed={voiceOpen}
                onClick={onVoice}
                aria-label={people ? `بث صوت مباشر، فيه ${people}` : 'بث صوت مباشر'}
                className={`${second} ${voiceOpen || speakers > 0 ? 'text-teal' : 'text-soft'}`}
              >
                <span className="relative">
                  <AudioLines aria-hidden="true" className="size-5.5" />
                  {people > 0 && <span className="absolute -top-1 start-3 min-w-5 rounded-full bg-teal px-1.5 text-center text-xs font-bold leading-5 text-night">{people}</span>}
                </span>
                <span className={words}>بث<span className="hidden @min-[20rem]:inline"> صوت مباشر</span></span>
              </button>
            )}
          </div>
        </div>
      </div>
      {menu && (
        <MainMenu me={me} roomId={room.id} waiting={state.openReports + state.openContacts} news={state.news} onView={onView} onProfile={onProfile} onLeave={onLeave} onClose={() => setMenu(false)} />
      )}
    </header>
  );
}
