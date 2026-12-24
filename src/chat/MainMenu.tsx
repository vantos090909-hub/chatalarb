import { useState, type ReactNode } from 'react';
import {
  ChevronDown, Coins, Crown, Download, Ellipsis, GalleryVerticalEnd, LogOut, Mail, Megaphone, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Star, UserPlus, UserRound, VenetianMask, type LucideIcon,
} from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import { can } from '../../shared/permissions';
import { canRunRoom, isStaff } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { display } from '../lib/display';
import { install, useInstalled } from '../lib/install';
import { Badge } from '../ui/Badge';
import { InstallHelp } from '../ui/InstallButton';
import { MenuItem, Popup } from '../ui/Popup';
import { seesStories, type View } from './views';

interface Props {
  me: Me;
  roomId: string;
  /** Reports and contact messages nobody has dealt with. */
  waiting: number;
  /** Public notices not read yet. */
  news: number;
  onView: (view: View) => void;
  onProfile: () => void;
  onLeave: (next: EntryOption | null) => void;
  onClose: () => void;
}

/** Everything behind the three-line button on the right: my profile first, the way out last. */
export function MainMenu({ me, roomId, waiting, news, onView, onProfile, onLeave, onClose }: Props) {
  const installed = useInstalled();
  const [more, setMore] = useState(false);
  const [help, setHelp] = useState(false);
  if (help) return <InstallHelp onClose={onClose} />;

  const item = (view: View, label: string, icon: LucideIcon, badge?: ReactNode) => (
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
    <Popup label="القائمة الرئيسية" onClose={onClose} className="start-2 top-13 max-h-[calc(var(--app-height,100dvh)-4rem)] w-64 sm:start-4">
      <ul>
        <MenuItem
          icon={UserRound}
          label="ملفي الشخصي"
          onClick={() => {
            onClose();
            onProfile();
          }}
        />
        {seesStories(me) && item('stories', 'ستوريات الأصدقاء', GalleryVerticalEnd)}
        {item('news', 'الإشعارات العامة', Megaphone, news > 0 && <Badge urgent count={news} />)}
        {can(me, 'friends') && item('addFriends', 'إضافة أصدقاء', UserPlus)}
        <li aria-hidden="true" className="mx-2 my-1 border-t border-line" />
        {isStaff(me.role) && item('admin', 'لوحة التحكم', ShieldCheck, waiting > 0 && <Badge count={waiting} />)}
        {(display().features.contact || me.role === 'owner') && item('contact', 'اتصل بنا', Mail)}
        {item('search', 'بحث', Search)}
        {item('vip', 'كبار الشخصيات', Crown)}
        {item('rich', 'الأثرياء', Coins)}
        <li>
          <button
            type="button"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="flex min-h-9 w-full items-center gap-3 rounded-lg px-3 text-start hover:bg-panel focus-visible:-outline-offset-2"
          >
            <Ellipsis aria-hidden="true" className="size-5 shrink-0 text-gold" />
            <span className="flex-1">المزيد</span>
            <ChevronDown aria-hidden="true" className={`size-4 text-dim transition-transform ${more ? 'rotate-180' : ''}`} />
          </button>
          {more && (
            <ul className="ms-4 border-s border-line ps-1">
              {item('perks', 'المستويات والمزايا', Star)}
              {item('privacy', 'بياناتك وخصوصيتك', VenetianMask)}
              {canRunRoom(me, roomId) && item('room', 'لوحة الغرفة', SlidersHorizontal)}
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
