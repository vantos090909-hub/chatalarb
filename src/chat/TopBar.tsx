import { useState } from 'react';
import { Bell, LogOut, Menu, MessageCircle, MessageCircleQuestion, Settings, UserPlus, UsersRound } from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import type { Room } from '../../shared/rooms';
import { canHaveFriends } from '../../shared/rules';
import type { Me } from '../../shared/types';
import type { ChatState } from '../lib/engine';
import { Badge } from '../ui/Badge';
import { MainMenu } from './MainMenu';
import { MemberBar } from './MemberBar';
import { RoomIcon } from './RoomIcon';
import type { View } from './views';

interface Props {
  state: ChatState;
  me: Me;
  room: Room;
  online: number;
  unread: number;
  onView: (view: View) => void;
  onRename: () => void;
  onProfile: () => void;
  onSettings: () => void;
  onLeave: (next: EntryOption | null) => void;
}

export function TopBar({ state, me, room, online, unread, onView, onRename, onProfile, onSettings, onLeave }: Props) {
  const [menu, setMenu] = useState(false);
  const friends = canHaveFriends(me);
  const talks = state.threads.filter((thread) => thread.request).length;
  const actions: { view: View; label: string; icon: typeof Bell; count: number }[] = [
    { view: 'private', label: 'الرسائل الخاصة', icon: MessageCircle, count: unread },
    { view: 'notices', label: 'الإشعارات', icon: Bell, count: state.notices },
    { view: 'requests', label: 'طلبات التحدث', icon: MessageCircleQuestion, count: talks },
    ...(friends
      ? [{ view: 'friendRequests' as const, label: 'طلبات الصداقة', icon: UserPlus, count: state.friendRequests }]
      : []),
  ];
  const member = <MemberBar me={me} onRename={onRename} onProfile={onProfile} onLeave={onLeave} />;
  const title = (
    <>
      <RoomIcon roomId={room.id} />
      <span className="truncate">{room.name}</span>
    </>
  );
  const small = 'icon-btn !size-9 sm:!size-11';

  return (
    <header className="relative shrink-0 border-b border-line bg-deep">
      <div className="flex h-13 items-center gap-0.5 px-1 sm:h-14 sm:gap-2 sm:px-3">
        <p className={`hidden shrink-0 whitespace-nowrap ps-1 font-kufi text-[1.35rem] leading-none text-gold sm:text-2xl ${friends ? 'min-[25rem]:block' : 'min-[22rem]:block'}`}>شات العرب</p>
        <div className="hidden min-w-0 items-center gap-3 lg:flex">
          <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />
          <h1 className="flex min-w-0 items-center gap-2 text-lg font-bold">{title}</h1>
          {!state.kickedUntil && <span className="whitespace-nowrap text-sm text-soft">{state.people.length} في الغرفة</span>}
        </div>
        <div className="ms-auto hidden lg:block">{member}</div>
        {friends && (
          <button
            type="button"
            title="الأصدقاء"
            onClick={() => onView('friends')}
            className="relative ms-auto flex h-10 shrink-0 flex-col items-center justify-center rounded-lg border border-gold/50 bg-gold-deep/50 px-1 text-[0.65rem] font-bold leading-none text-gold hover:bg-gold-deep sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm lg:ms-0"
          >
            <UsersRound aria-hidden="true" className="size-5" />
            الأصدقاء
            {state.activeFriends.length > 0 && (
              <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full border-2 border-deep bg-[#6fdc8c]"><span className="sr-only">لك أصدقاء متصلون</span></span>
            )}
          </button>
        )}
        <div role="group" aria-label="الرسائل والطلبات" className={`flex items-center lg:ms-0 ${friends ? '' : 'ms-auto'}`}>
          {actions.map(({ view, label, icon: Icon, count }) => (
            <button
              key={view}
              type="button"
              title={label}
              onClick={() => onView(view)}
              aria-label={count ? `${label}، ${count} جديد` : label}
              className={`${small} relative`}
            >
              <Icon className={`size-5.5 ${count ? 'text-gold' : ''}`} />
              {count > 0 && <span className="absolute -top-1 start-0 leading-none"><Badge count={count} /></span>}
            </button>
          ))}
        </div>
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line" />
        <button type="button" title="الإعدادات" onClick={onSettings} aria-label="الإعدادات والخصوصية" className={small}>
          <Settings className="size-5.5" />
        </button>
        <button type="button" title="خروج" onClick={() => onLeave(null)} aria-label="خروج" className={small}>
          <LogOut className="size-5.5 -scale-x-100" />
        </button>
        <button type="button" title="القائمة" onClick={() => setMenu(true)} aria-expanded={menu} aria-label="القائمة" className={small}>
          <Menu className="size-6" />
        </button>
        {menu && (
          <MainMenu
            me={me}
            roomId={room.id}
            online={online}
            waiting={state.openReports + state.openContacts}
            onView={onView}
            onProfile={onProfile}
            onLeave={onLeave}
            onClose={() => setMenu(false)}
          />
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-line px-2 py-1 lg:hidden short:hidden">
        <div className="min-w-0">{member}</div>
        <h1 className="ms-auto flex min-w-0 items-center gap-1.5 text-sm font-bold">{title}</h1>
      </div>
    </header>
  );
}
