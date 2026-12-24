import { can } from '../../shared/permissions';
import { canRunRoom, isStaff } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { display } from '../lib/display';

/** Everything the side panel can show. */
export const VIEWS = {
  private: 'الرسائل الخاصة',
  notices: 'الإشعارات',
  stories: 'ستوريات الأصدقاء',
  addFriends: 'إضافة أصدقاء',
  friends: 'الأصدقاء',
  online: 'المتواجدين',
  search: 'البحث',
  vip: 'كبار الشخصيات',
  rich: 'الأثرياء',
  news: 'الإشعارات العامة',
  contact: 'اتصل بنا',
  perks: 'المستويات والمزايا',
  privacy: 'بياناتك وخصوصيتك',
  room: 'لوحة الغرفة',
  admin: 'لوحة التحكم',
};
export type View = keyof typeof VIEWS;

/** The owner keeps the wall even where it is switched off for everyone else. */
export const seesStories = (me: Me) => me.role === 'owner' || (can(me, 'friends') && display().features.stories);

/** Losing a rank or leaving a rented room closes the views that came with it. */
export function allowedView(view: View, me: Me, roomId: string): View {
  const allowed =
    view === 'friends' || view === 'addFriends'
      ? can(me, 'friends')
      : view === 'stories'
        ? seesStories(me)
      : view === 'room'
        ? canRunRoom(me, roomId)
        : view === 'admin'
          ? isStaff(me.role)
          : true;
  return allowed ? view : 'online';
}
