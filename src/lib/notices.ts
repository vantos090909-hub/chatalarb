import { findRoom, roomLabel } from '../../shared/rooms';
import { AWARDS, ROLE_LABELS, TITLES } from '../../shared/rules';
import type { Notice } from '../../shared/types';
import { dateText } from './dates';

export function noticeText({ kind, actor, roomId, text, delta, role, title, award, until }: Notice): string {
  const who = actor?.name ?? 'الإدارة';
  const room = findRoom(roomId);
  const place = room ? roomLabel(room) : '';
  const end = until ? ` حتى ${dateText(until)}` : '';
  const points = Math.abs(delta);
  switch (kind) {
    case 'mention':
      return `ذكرك ${who} في ${place}: ${text}`;
    case 'friend':
      return `قبل ${who} طلب صداقتك`;
    case 'reply':
      return `رد المالك على رسالتك: ${text}`;
    case 'grant':
      return delta > 0 ? `أضاف لك المالك نقاطاً: ${points}` : `خصم المالك من نقاطك: ${points}`;
    case 'gift':
      return `أهداك ${who} نقاطاً في ${place}: ${points}`;
    case 'rank':
      return `رتبتك الآن ${role ? ROLE_LABELS[role] : ''}${end}`;
    case 'rankEnded':
      return `انتهت رتبة ${role ? ROLE_LABELS[role] : ''}`;
    case 'title':
      return `منحك المالك لقب ${title ? TITLES[title].label : ''}${end}`;
    case 'titleEnded':
      return `انتهى لقب ${title ? TITLES[title].label : ''}`;
    case 'award':
      return `منحك ${who} ${award ? `«${AWARDS[award].label}» ${AWARDS[award].icon}` : 'وساماً'}`;
    case 'awardEnded':
      return `أُزيل عنك ${award ? `«${AWARDS[award].label}» ${AWARDS[award].icon}` : 'وسام'}`;
    case 'rent':
      return `استأجرت ${place}${end}`;
    case 'rentEnded':
      return `انتهى تأجيرك لـ${place}`;
  }
}
