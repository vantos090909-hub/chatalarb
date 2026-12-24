import { useCallback, useEffect, useState } from 'react';
import { findRoom } from '../../shared/rooms';
import { AWARDS, ROLE_LABELS, TITLES } from '../../shared/rules';
import type { Operation } from '../../shared/types';
import { errorText, get } from '../lib/api';
import { dateText, momentText } from '../lib/dates';
import { ErrorLine } from '../ui/Dialog';

/** What happened, in words. `mine` reads from the member's own side. */
function describe({ kind, actor, target, roomId, role, title, award, until }: Operation, myId: string | null): string {
  const who = target.id === myId ? '' : ` ${target.name}`;
  const by = actor ? (actor.id === myId ? 'أنت' : actor.name) : '';
  const room = findRoom(roomId)?.name ?? '';
  const end = until ? ` حتى ${dateText(until)}` : '';
  switch (kind) {
    case 'welcome':
      return `نقاط التسجيل${who}`;
    case 'grant':
      return `تعديل نقاط${who} من المالك`;
    case 'gift':
      return actor?.id === myId ? `أهديت${who} في ${room}` : `هدية${who && ` إلى${who}`} من ${by} في ${room}`;
    case 'rename':
      return `تعديل اسم${who}`;
    case 'rank':
      return `رتبة${who}: ${role ? ROLE_LABELS[role] : ''}${end}`;
    case 'rankEnded':
      return `انتهت رتبة ${role ? ROLE_LABELS[role] : ''}${who}`;
    case 'title':
      return `لقب${who}: ${title ? TITLES[title].label : ''}${end}`;
    case 'titleEnded':
      return `انتهى لقب ${title ? TITLES[title].label : ''}${who}`;
    case 'award':
      return `منح ${award ? `«${AWARDS[award].label}»` : 'وسام'}${who && ` إلى${who}`}${by && ` من ${by}`}`;
    case 'awardEnded':
      return `إزالة ${award ? `«${AWARDS[award].label}»` : 'وسام'}${who && ` عن${who}`}${by && ` من ${by}`}`;
    case 'rent':
      return `تأجير ${room}${who && ` إلى${who}`}${end}`;
    case 'rentEnded':
      return `انتهى تأجير ${room}${who}`;
  }
}

/** The record of points, gifts, ranks and rentals. Without `myId` it lists everyone's, for the owner. */
export function OperationsLog({ myId = null }: { myId?: string | null }) {
  const [list, setList] = useState<Operation[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (before?: string) => {
      try {
        const params = new URLSearchParams({ scope: myId ? 'mine' : 'all', ...(before ? { before } : {}) });
        const page = await get<{ operations: Operation[]; more: boolean }>(`operations?${params}`);
        setList((current) => [...(before ? (current ?? []) : []), ...page.operations]);
        setMore(page.more);
        setError(null);
      } catch (cause) {
        setError(errorText(cause));
      }
    },
    [myId]
  );
  useEffect(() => void load(), [load]);

  return (
    <div>
      <ErrorLine>{error}</ErrorLine>
      {!list && !error && <p role="status" className="text-sm text-soft">جارٍ التحميل…</p>}
      {list?.length === 0 && <p className="text-sm text-soft">لا عمليات بعد.</p>}
      <ol className="divide-y divide-line">
        {list?.map((operation) => {
          // A gift I gave does not change my own balance.
          const given = myId !== null && operation.target.id !== myId;
          return (
            <li key={operation.id} className="flex items-start gap-3 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block leading-snug [overflow-wrap:anywhere]">{describe(operation, myId)}</span>
                <span className="block text-xs text-soft">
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
