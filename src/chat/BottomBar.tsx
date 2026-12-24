import type { ReactNode } from 'react';
import { DoorOpen, LayoutGrid, Users, UsersRound, type LucideIcon } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { RadioPlayer } from './RadioPlayer';

/** One place on the bottom bar. */
const TAB =
  'flex min-h-11 w-full min-w-fit flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl bg-raise/60 px-1 text-xs hover:bg-raise focus-visible:-outline-offset-2 short:min-h-8 short:flex-row short:gap-2 sm:max-w-52 sm:flex-row sm:gap-2 sm:text-sm';

interface Props {
  online: number;
  /** Reports and contact messages nobody has dealt with, for those who can. */
  waiting: number;
  /** Off for guests, who have no friends list. */
  friends: boolean;
  radio: boolean;
  optionsOpen: boolean;
  roomsOpen: boolean;
  friendsOpen: boolean;
  onlineOpen: boolean;
  onOptions: () => void;
  onRooms: () => void;
  onFriends: () => void;
  onOnline: () => void;
}

/** From the right: everything one can change, the rooms, friends, the people here, and the radio. */
export function BottomBar({ online, waiting, friends, radio, optionsOpen, roomsOpen, friendsOpen, onlineOpen, onOptions, onRooms, onFriends, onOnline }: Props) {
  const tab = (label: ReactNode, Icon: LucideIcon, on: boolean, act: () => void, badge?: ReactNode) => (
    <button type="button" onClick={act} aria-pressed={on} className={`${TAB} ${on ? 'text-gold' : 'text-soft'}`}>
      <span className="relative">
        <Icon aria-hidden="true" className="size-5.5 short:size-4" />
        {badge}
      </span>
      <span>{label}</span>
    </button>
  );
  return (
    <nav aria-label="الشريط السفلي" className="shrink-0 border-t border-line bg-deep pb-[env(safe-area-inset-bottom)] tiny:hidden">
      <div className="flex justify-center gap-2.5 px-2 py-1.5 short:py-1 sm:gap-4 sm:px-4">
        {tab('الخيارات', LayoutGrid, optionsOpen, onOptions, waiting > 0 && <span className="absolute -top-1 start-3 leading-none"><Badge count={waiting} /></span>)}
        {tab('الغرف', DoorOpen, roomsOpen, onRooms)}
        {friends && tab('الأصدقاء', UsersRound, friendsOpen, onFriends)}
        {tab(<>المتواجدين <span className="font-bold text-teal">{online}</span></>, Users, onlineOpen, onOnline)}
        {radio && <RadioPlayer tab={TAB} />}
      </div>
    </nav>
  );
}
