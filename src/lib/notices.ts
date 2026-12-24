import { roomLabel } from '../../shared/rooms';
import { AWARDS, ROLE_LABELS, TITLES } from '../../shared/rules';
import type { Notice } from '../../shared/types';
import { dateText } from './dates';
import { findRoom } from './rooms';

export function noticeText({ kind, actor, roomId, text, delta, role, title, award, until }: Notice): string {
  const who = actor?.name ?? 'الإدارة';
  const room = findRoom(roomId);
  // A deleted room is known only by the name written down then.
  const place = room ? roomLabel(room) : text ? roomLabel({ name: text }) : 'غرفة محذوفة';
  const end = until ? ` حتى ${dateText(until)}` : '';
  const points = Math.abs(delta);
  switch (kind) {
    case 'mention':
      return `ذكرك ${who} في ${place}: ${text}`;
    case 'comment':
      return `علّق ${who} على ستوريك: ${text}`;
    case 'story':
      return `${who} نشر ستوري جديداً${text ? `: ${text}` : ''}`;
    case 'frame':
      return `منحك ${who} إطار ${text}`;
    case 'frameRemoved':
      return `أزال ${who} إطار ${text}`;
    case 'friend':
      return `تم قبول طلب صداقة: ${who} صديقك الآن`;
    case 'talk':
      return `تم قبول التحدث معك: ${who} يستقبل رسائلك الآن`;
    case 'renamed':
      return `غيّر ${who} اسمك: ${text}`;
    case 'reply':
      return `رد المالك على رسالتك: ${text}`;
    case 'grant':
      return delta > 0 ? `أضاف لك ${who} نقاطاً: ${points}` : `خصم ${who} من نقاطك: ${points}`;
    case 'gift':
      return `أهداك ${who} نقاطاً في ${place}: ${points}`;
    case 'rank':
      return `غيّر ${who} رتبتك إلى ${role ? ROLE_LABELS[role] : ''}${end}`;
    case 'rankEnded':
      return `انتهت رتبة ${role ? ROLE_LABELS[role] : ''}`;
    case 'title':
      return `منحك ${who} لقب ${title ? TITLES[title].label : ''}${end}`;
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
