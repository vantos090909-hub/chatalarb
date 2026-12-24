import { useCallback, useEffect, useRef, useState } from 'react';
import { AWARDS, ROLE_LABELS, TITLES } from '../../shared/rules';
import type { Operation, OperationKind } from '../../shared/types';
import { errorText, get } from '../lib/api';
import { dateText, momentText } from '../lib/dates';
import { ErrorLine } from '../ui/Dialog';
import { findRoom } from '../lib/rooms';
import { Name, Words } from '../ui/PersonName';

const FILTERS = [
  { id: '', label: 'الكل' },
  { id: 'ranks', label: 'الرتب والألقاب' },
  { id: 'points', label: 'النقاط' },
  { id: 'sanctions', label: 'الطرد والكتم والحظر' },
  { id: 'messages', label: 'الرسائل والمراجعة' },
  { id: 'names', label: 'الأسماء' },
  { id: 'rooms', label: 'الغرف' },
  { id: 'settings', label: 'الإعدادات' },
];

/** Kinds whose own words already say who did it, or that nobody did. */
const SELF_TOLD = new Set<OperationKind>(['welcome', 'gift', 'rename', 'rankEnded']);

/** What happened, in words. `mine` reads from the member's own side. */
function describe({ kind, actor, target, roomId, role, title, award, until, note }: Operation, myId: string | null): string {
  const who = !target || target.id === myId ? '' : ` ${target.name}`;
  // Guests are deleted after a while; the record keeps the name they had.
  const about = who || (note && ` ${note}`);
  const by = actor ? (actor.id === myId ? 'أنت' : actor.name) : '';
  const room = roomId === '*' ? 'كل الغرف' : (findRoom(roomId)?.name ?? (note || 'غرفة محذوفة'));
  const place = roomId === '*' ? 'كل الغرف' : (findRoom(roomId)?.name ?? 'غرفة محذوفة');
  const end = until ? ` حتى ${dateText(until)}` : '';
  const moment = until ? ` حتى ${momentText(until)}` : '';
  switch (kind) {
    case 'welcome':
      return `نقاط التسجيل${who}`;
    case 'grant':
      return `تعديل نقاط${who}`;
    case 'gift':
      return actor?.id === myId ? `أهديت${who} في ${room}` : `هدية${who && ` إلى${who}`} من ${by} في ${room}`;
    case 'rename':
      return note ? `تعديل الاسم: ${note}` : `تعديل اسم${who}`;
    case 'renamed':
      return `تغيير الاسم من الإدارة: ${note}`;
    case 'ban':
      return `حظر حساب ${note}${until ? moment : ' نهائياً'}`;
    case 'unban':
      return `فك حظر حساب ${note}`;
    case 'banIp':
      return `حظر IP: ${note}${until ? moment : ' نهائياً'}`;
    case 'unbanIp':
      return `فك حظر IP: ${note}`;
    case 'roomAdded':
      return `إنشاء غرفة ${note}`;
    case 'roomEdited':
      return `تعديل غرفة ${note}`;
    case 'roomRemoved':
      return `حذف غرفة ${note}`;
    case 'roomLocked':
      return `قفل غرفة ${note || place}`;
    case 'roomOpened':
      return `فتح غرفة ${note || place}`;
    case 'roomCleared':
      return `مسح رسائل غرفة ${note || place} رسالة`;
    case 'roomStyled':
      return `تغيير لون أو خلفية ${place}`;
    case 'roomGuarded':
      return `كلمة سر جديدة لغرفة ${note || place}`;
    case 'roomUnguarded':
      return `إزالة كلمة سر غرفة ${note || place}`;
    case 'kick':
      return `طرد${about} من ${place}${moment}`;
    case 'mute':
      return `كتم${about} في ${place}${moment}`;
    case 'lifted':
      return `إلغاء طرد أو كتم${about} في ${place}`;
    case 'erased':
      return `حذف ${roomId ? 'رسالة ' : ''}${note}${roomId ? ` في ${place}` : ''}`;
    case 'chatCleared':
      return `مسح محادثة خاصة: ${note}`;
    case 'watch':
      return `مراجعة خاص: ${note}`;
    case 'news':
      return `إشعار عام${roomId ? ` في ${place}` : ''}: ${note}`;
    case 'newsRemoved':
      return `حذف إشعار: ${note}`;
    case 'reportClosed':
      return 'إغلاق بلاغ';
    case 'policy':
      return `تعديل الصلاحيات: ${note}`;
    case 'terms':
      return `تعديل المحظورات: ${note}`;
    case 'radio':
      return `تعديل قنوات الراديو: ${note}`;
    case 'tones':
      return 'تعديل نغمات الإشعارات';
    case 'entry':
      return 'تعديل شاشة الدخول';
    case 'app':
      return `هوية التطبيق: ${note}`;
    case 'guestsCleaned':
      return `تنظيف الزوار: ${note}`;
    case 'bot':
      return `منع Superbot رسالة ${note}`;
    case 'rank':
      return `رتبة${about}: ${role ? ROLE_LABELS[role] : ''}${end}`;
    case 'rankEnded':
      return `انتهت رتبة ${role ? ROLE_LABELS[role] : ''}${who}`;
    case 'title':
      return `لقب${who}: ${title ? TITLES[title].label : ''}${end}`;
    case 'titleEnded':
      return `انتهى لقب ${title ? TITLES[title].label : ''}${who}`;
    case 'award':
      return `منح ${award ? `«${AWARDS[award].label}»` : 'وسام'}${about && ` إلى${about}`}${by && ` من ${by}`}`;
    case 'awardEnded':
      return `إزالة ${award ? `«${AWARDS[award].label}»` : 'وسام'}${about && ` عن${about}`}${by && ` من ${by}`}`;
    case 'frame':
      return `إطار${about}: ${note}`;
    case 'frameRemoved':
      return `إزالة إطار ${note}${about}`;
    case 'rent':
      return `تأجير ${room}${who && ` إلى${who}`}${end}`;
    case 'rentEnded':
      return `انتهى تأجير ${room}${who}`;
  }
}

/** The record of everything done in the chat, with who did it and when. With `myId` it lists only that member's points, ranks and names. */
export function OperationsLog({ myId = null }: { myId?: string | null }) {
  const [filter, setFilter] = useState('');
  const [list, setList] = useState<Operation[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Another list may be chosen before this one arrives.
  const asked = useRef(0);

  const load = useCallback(
    async (before?: string) => {
      const ask = ++asked.current;
      try {
        const params = new URLSearchParams({ scope: myId ? 'mine' : 'all', ...(filter ? { filter } : {}), ...(before ? { before } : {}) });
        const page = await get<{ operations: Operation[]; more: boolean }>(`operations?${params}`);
        if (ask !== asked.current) return;
        setList((current) => [...(before ? (current ?? []) : []), ...page.operations]);
        setMore(page.more);
        setError(null);
      } catch (cause) {
        if (ask === asked.current) setError(errorText(cause));
      }
    },
    [myId, filter]
  );
  useEffect(() => void load(), [load]);

  return (
    <div>
      {!myId && (
        <div role="group" aria-label="تصفية السجل" className="flex flex-wrap gap-1 pb-2">
          {FILTERS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-8 rounded-full border px-2.5 text-sm ${filter === id ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      <ErrorLine>{error}</ErrorLine>
      {!list && !error && <p role="status" className="text-sm text-soft">جارٍ التحميل…</p>}
      {list?.length === 0 && <p className="text-sm text-soft">لا عمليات بعد.</p>}
      <ol className="divide-y divide-line">
        {list?.map((operation) => {
          // A gift I gave does not change my own balance.
          const given = myId !== null && operation.target?.id !== myId;
          return (
            <li key={operation.id} className="flex items-start gap-3 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block leading-snug [overflow-wrap:anywhere]"><Words>{describe(operation, myId)}</Words></span>
                <span className="block text-xs text-soft">
                  {!SELF_TOLD.has(operation.kind) && (
                    <>بواسطة {operation.actor ? <Name className="text-gold">{operation.actor.name}</Name> : 'النظام الآلي'} · </>
                  )}
                  {momentText(operation.createdAt)}
                  {operation.balance !== null && !given && ` · الرصيد ${operation.balance}`}
                </span>
              </span>
              {operation.delta !== 0 && (
                <bdi dir="ltr" className={`font-bold tabular-nums ${given ? 'text-soft' : operation.delta > 0 ? 'text-teal' : 'text-rose'}`}>
                  {operation.delta > 0 ? `+${operation.delta}` : operation.delta}
                </bdi>
              )}
            </li>
          );
        })}
      </ol>
      {more && (
        <button type="button" onClick={() => void load(list?.[list.length - 1]?.createdAt)} className="btn btn-quiet mt-2 w-full text-sm">
          عرض الأقدم
        </button>
      )}
    </div>
  );
}
