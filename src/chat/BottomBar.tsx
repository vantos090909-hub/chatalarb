import { useState } from 'react';
import {
  DoorOpen, LayoutGrid, MessageCircle, MessageCircleOff, Paintbrush, Pencil, Settings, ShieldCheck, SlidersHorizontal, UserPlus, UserRound,
  Users, UsersRound, Volume2, VolumeX,
} from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import { canHaveFriends, canRunRoom, canStyleRoom, isStaff } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { errorText } from '../lib/api';
import type { ChatEngine, ChatState } from '../lib/engine';
import { Badge } from '../ui/Badge';
import { MenuItem, Popup } from '../ui/Popup';
import type { View } from './views';

interface Props {
  engine: ChatEngine;
  state: ChatState;
  me: Me;
  online: number;
  /** What is on screen beside the room, to mark its button. */
  view: View | null;
  roomsOpen: boolean;
  onRooms: () => void;
  onView: (view: View) => void;
  onProfile: () => void;
  onRename: () => void;
  onLook: () => void;
  onSettings: () => void;
  onLeave: (next: EntryOption | null) => void;
}

export function BottomBar({ engine, state, me, online, view, roomsOpen, onRooms, onView, onProfile, onRename, onLook, onSettings, onLeave }: Props) {
  const [options, setOptions] = useState(false);
  const guest = me.role === 'guest';
  const waiting = state.openReports + state.openContacts;
  const save = (change: Parameters<ChatEngine['saveSettings']>[0]) =>
    void engine.saveSettings(change).catch((cause) => engine.notify(errorText(cause)));
  const then = (act: () => void) => () => {
    setOptions(false);
    act();
  };

  const tab = 'flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-xs hover:bg-raise focus-visible:-outline-offset-2 sm:max-w-40 sm:flex-row sm:gap-2 sm:text-sm';
  const tint = (on: boolean) => (on ? 'text-gold' : 'text-soft');

  return (
    <nav aria-label="الشريط السفلي" className="relative shrink-0 border-t border-line bg-deep pb-[env(safe-area-inset-bottom)] short:hidden">
      <div className="flex gap-1 px-1 lg:justify-center">
        <button type="button" onClick={() => setOptions(true)} aria-expanded={options} className={`${tab} ${tint(options)}`}>
          <span className="relative">
            <LayoutGrid aria-hidden="true" className="size-5.5" />
            {isStaff(me.role) && waiting > 0 && <span className="absolute -top-2 start-3 leading-none"><Badge count={waiting} /></span>}
          </span>
          الخيارات
        </button>
        <button type="button" onClick={onRooms} aria-pressed={roomsOpen} className={`${tab} ${tint(roomsOpen)}`}>
          <DoorOpen aria-hidden="true" className="size-5.5" />
          الغرف
        </button>
        <button type="button" onClick={() => onView('online')} aria-pressed={view === 'online'} className={`${tab} ${tint(view === 'online')}`}>
          <Users aria-hidden="true" className="size-5.5" />
          <span>
            المتصلون <span className="font-bold text-teal">{online}</span>
          </span>
        </button>
        {canHaveFriends(me) && (
          <button type="button" onClick={() => onView('friends')} aria-pressed={view === 'friends'} className={`${tab} ${tint(view === 'friends')}`}>
            <span className="relative">
              <UsersRound aria-hidden="true" className="size-5.5" />
              {state.activeFriends.length > 0 && <span className="absolute -end-0.5 -top-0.5 size-2 rounded-full bg-[#6fdc8c]"><span className="sr-only">لك أصدقاء متصلون</span></span>}
            </span>
            الأصدقاء
          </button>
        )}
      </div>
      {options && (
        <Popup label="الخيارات" onClose={() => setOptions(false)} className="bottom-full start-1 mb-1 max-h-[calc(var(--app-height,100dvh)-5rem)] w-64">
          <ul>
            {guest && <MenuItem icon={UserPlus} label="إنشاء حساب" onClick={() => onLeave('signUp')} />}
            <MenuItem icon={UserRound} label="ملفي الشخصي" onClick={then(onProfile)} />
            {!guest && <MenuItem icon={Pencil} label="تعديل الاسم" onClick={then(onRename)} />}
            <MenuItem
              icon={me.soundOn ? Volume2 : VolumeX}
              label={me.soundOn ? 'إسكات النغمات' : 'تشغيل النغمات'}
              onClick={then(() => save({ soundOn: !me.soundOn }))}
            />
            <MenuItem
              icon={me.dmClosed ? MessageCircle : MessageCircleOff}
              label={me.dmClosed ? 'فتح الخاص' : 'إغلاق الخاص'}
              onClick={then(() => save({ dmClosed: !me.dmClosed }))}
            />
            {canStyleRoom(me, state.roomId) && <MenuItem icon={Paintbrush} label="لون الغرفة وخلفيتها" onClick={then(onLook)} />}
            {canRunRoom(me, state.roomId) && <MenuItem icon={SlidersHorizontal} label="لوحة الغرفة" onClick={then(() => onView('room'))} />}
            {isStaff(me.role) && (
              <MenuItem icon={ShieldCheck} label="لوحة الإدارة" badge={waiting > 0 && <Badge count={waiting} />} onClick={then(() => onView('admin'))} />
            )}
            <MenuItem icon={Settings} label="كل الإعدادات" onClick={then(onSettings)} />
          </ul>
        </Popup>
      )}
    </nav>
  );
}
