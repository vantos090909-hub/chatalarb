import { useState } from 'react';
import { CalendarClock, X } from 'lucide-react';
import { roomLabel } from '../../shared/rooms';
import { ROLE_LABELS, TITLES } from '../../shared/rules';
import type { Ending, Me } from '../../shared/types';
import { untilText } from '../lib/dates';
import { findRoom } from '../lib/rooms';

const KEY = 'chat-endings-read';
const DAY = 86_400_000;

const LEFT = { zero: 'اليوم', one: 'خلال يوم', two: 'خلال يومين', few: '', many: '', other: '' };
function leftText(endsAt: string): string {
  const days = Math.ceil((Date.parse(endsAt) - Date.now()) / DAY);
  return LEFT[new Intl.PluralRules('ar').select(days)] || `خلال ${days} أيام`;
}

function whatEnds({ kind, roomId }: Ending, me: Me): string {
  if (kind === 'rank') return `رتبتك «${ROLE_LABELS[me.role]}»`;
  if (kind === 'title') return `لقبك «${me.title ? TITLES[me.title].label : ''}»`;
  const room = findRoom(roomId);
  return `تأجيرك لـ${room ? roomLabel(room) : 'الغرفة'}`;
}

/** Warns three days ahead that a rank, a title or a rental ends. Closing it hides it until the next day. */
export function EndingNotice({ me }: { me: Me }) {
  const mark = `${new Date().toDateString()} ${me.id} ${me.endings.map(({ kind, roomId, endsAt }) => `${kind}${roomId ?? ''}${endsAt}`).join()}`;
  const [read, setRead] = useState(() => localStorage.getItem(KEY));
  if (me.endings.length === 0 || read === mark) return null;
  const rank = me.endings.some(({ kind }) => kind === 'rank');
  return (
    <div role="note" aria-label="تحذير انتهاء" className="flex shrink-0 items-start gap-2.5 border-b border-rose/50 bg-raise ps-3 text-sm leading-relaxed">
      <CalendarClock aria-hidden="true" className="mt-2.5 size-4 shrink-0 text-rose" />
      <p className="flex-1 py-1.5">
        {me.endings.map((ending) => (
          <span key={`${ending.kind}${ending.roomId}`} className="block">
            ينتهي {whatEnds(ending, me)} {leftText(ending.endsAt)} ({untilText(ending.endsAt)}).
          </span>
        ))}
        <span className="text-soft">
          {rank
            ? me.registered
              ? 'بعدها تعود عضواً عادياً مسجلاً بإيميلك، ويبقى اسمك ونقاطك. للتجديد راسل المالك.'
              : 'بعدها تعود عضواً عادياً على هذا المتصفح. للتجديد راسل المالك.'
            : 'يبقى حسابك ونقاطك كما هي. للتجديد راسل المالك.'}
        </span>
      </p>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(KEY, mark);
          setRead(mark);
        }}
        aria-label="إغلاق التحذير"
        className="icon-btn !h-10"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
