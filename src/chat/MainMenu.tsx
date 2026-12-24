import { useState, type ReactNode } from 'react';
import {
  ChevronDown, Coins, Crown, Download, Ellipsis, LogOut, Mail, Newspaper, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Star, UserRound,
  Users, VenetianMask,
} from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import { canRunRoom, isStaff } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { install, useInstalled } from '../lib/install';
import { Badge } from '../ui/Badge';
import { InstallHelp } from '../ui/InstallButton';
import { MenuItem, Popup } from '../ui/Popup';
import type { View } from './views';

interface Props {
  me: Me;
  roomId: string;
  online: number;
  /** Reports and contact messages nobody has dealt with. */
  waiting: number;
  onView: (view: View) => void;
  onProfile: () => void;
  onLeave: (next: EntryOption | null) => void;
  onClose: () => void;
}

/** Everything behind the three-line button. */
export function MainMenu({ me, roomId, online, waiting, onView, onProfile, onLeave, onClose }: Props) {
  const installed = useInstalled();
  const [more, setMore] = useState(false);
  const [help, setHelp] = useState(false);
  if (help) return <InstallHelp onClose={onClose} />;

  const item = (view: View, label: string, icon: typeof Users, badge?: ReactNode) => (
    <MenuItem
      icon={icon}
      label={label}
      badge={badge}
      onClick={() => {
        onClose();
        onView(view);
      }}
    />
  );

  return (
    <Popup label="القائمة الرئيسية" onClose={onClose} className="end-1 top-13 max-h-[calc(var(--app-height,100dvh)-4rem)] w-64 sm:top-14">
      <ul>
        <MenuItem
          icon={UserRound}
          label="ملفي الشخصي"
          onClick={() => {
            onClose();
            onProfile();
          }}
        />
        {item('online', 'متصل', Users, <span className="text-sm text-teal">{online}</span>)}
        {item('news', 'الأخبار', Newspaper)}
        {item('contact', 'اتصل بنا', Mail)}
        {item('search', 'بحث', Search)}
        {item('vip', 'كبار الشخصيات', Crown)}
        {item('rich', 'الأثرياء', Coins)}
        <li>
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start hover:bg-panel focus-visible:-outline-offset-2"
          >
            <Ellipsis aria-hidden="true" className="size-5 shrink-0 text-gold" />
            <span className="flex-1">المزيد</span>
            {isStaff(me.role) && !more && waiting > 0 && <Badge count={waiting} />}
            <ChevronDown aria-hidden="true" className={`size-4 text-dim transition-transform ${more ? 'rotate-180' : ''}`} />
          </button>
          {more && (
            <ul className="ms-4 border-s border-line ps-1">
              {item('perks', 'المستويات والمزايا', Star)}
              {item('privacy', 'بياناتك وخصوصيتك', VenetianMask)}
              {canRunRoom(me, roomId) && item('room', 'لوحة الغرفة', SlidersHorizontal)}
              {isStaff(me.role) && item('admin', 'لوحة الإدارة', ShieldCheck, waiting > 0 && <Badge count={waiting} />)}
            </ul>
          )}
        </li>
        {!installed && (
          <MenuItem icon={Download} label="تطبيق الأندرويد والتثبيت" onClick={async () => ((await install()) ? onClose() : setHelp(true))} />
        )}
        <MenuItem icon={RefreshCw} label="تحديث الصفحة" onClick={() => location.reload()} />
        <MenuItem icon={LogOut} label="خروج" danger onClick={() => onLeave(null)} />
      </ul>
    </Popup>
  );
}
