import { canHaveFriends, canRunRoom, isStaff } from '../../shared/rules';
import type { Me } from '../../shared/types';

/** Everything the side panel can show. */
export const VIEWS = {
  private: 'الرسائل الخاصة',
  requests: 'طلبات التحدث',
  notices: 'الإشعارات',
  friendRequests: 'طلبات الصداقة',
  friends: 'الأصدقاء',
  online: 'المتصلون',
  search: 'البحث',
  vip: 'كبار الشخصيات',
  rich: 'الأثرياء',
  news: 'الأخبار',
  contact: 'اتصل بنا',
  perks: 'المستويات والمزايا',
  privacy: 'بياناتك وخصوصيتك',
  room: 'لوحة الغرفة',
  admin: 'لوحة الإدارة',
};
export type View = keyof typeof VIEWS;

/** Losing a rank or leaving a rented room closes the views that came with it. */
export function allowedView(view: View, me: Me, roomId: string): View {
  const allowed =
    view === 'friends' || view === 'friendRequests'
      ? canHaveFriends(me)
      : view === 'room'
        ? canRunRoom(me, roomId)
        : view === 'admin'
          ? isStaff(me.role)
          : true;
  return allowed ? view : 'online';
}
