import { useEffect } from 'react';
import { AtSign, Award, Coins, Crown, Frame, KeyRound, Mail, MessageCircleHeart, MessageSquareText, Pencil, Sparkles, UserRoundCheck } from 'lucide-react';
import type { Notice } from '../../shared/types';
import { momentText } from '../lib/dates';
import { noticeText } from '../lib/notices';
import { useData } from '../lib/useData';
import { ErrorLine } from '../ui/Dialog';
import { EmptyNote } from './PersonRow';
import { Words } from '../ui/PersonName';

const ICONS: Record<Notice['kind'], typeof Mail> = {
  mention: AtSign,
  friend: UserRoundCheck,
  talk: MessageCircleHeart,
  reply: Mail,
  comment: MessageSquareText,
  story: Sparkles,
  frame: Frame,
  frameRemoved: Frame,
  renamed: Pencil,
  grant: Coins,
  gift: Coins,
  rank: Crown,
  rankEnded: Crown,
  title: Crown,
  titleEnded: Crown,
  award: Award,
  awardEnded: Award,
  rent: KeyRound,
  rentEnded: KeyRound,
};

interface Props {
  unread: number;
  onRead: () => void;
  /** Opens a story, the room of a mention, or the profile of whoever caused the notice. */
  onOpen: (notice: Notice) => void;
}

/** Loading the list marks it as read. */
export function Notices({ unread, onRead, onOpen }: Props) {
  // Asks again only when something new came, not when the count falls to zero after reading.
  const { data, error, load } = useData<{ notices: Notice[] }>('notices');
  useEffect(() => {
    if (unread > 0) void load().then(onRead);
  }, [unread, load, onRead]);

  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;
  return (
    <>
      {data.notices.length === 0 && (
        <EmptyNote>
          لا إشعارات بعد. هنا يصلك المنشن وستوريات الأصدقاء والتعليقات على ستوريك وقبول الصداقة وكل تغيير في نقاطك أو رتبتك أو غرفتك.
        </EmptyNote>
      )}
      <ul>
        {data.notices.map((notice) => {
          const Icon = ICONS[notice.kind];
          const opens = notice.kind === 'mention' || notice.actor;
          const body = (
            <>
              <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold" />
              <span className="min-w-0">
                <span className="block leading-relaxed [overflow-wrap:anywhere]"><Words>{noticeText(notice)}</Words></span>
                {notice.kind === 'story' && <span className="block text-sm text-teal">اضغط لتشاهده وتعلّق عليه</span>}
                <time dateTime={notice.createdAt} className="block text-xs text-soft">{momentText(notice.createdAt)}</time>
              </span>
            </>
          );
          const look = 'flex w-full items-start gap-3 rounded-lg px-2 py-2.5 text-start';
          return (
            <li key={notice.id} className={`border-b border-line/60 last:border-0 ${notice.unread ? 'bg-gold-deep/30' : ''}`}>
              {opens ? (
                <button type="button" onClick={() => onOpen(notice)} className={`${look} hover:bg-raise focus-visible:-outline-offset-2`}>{body}</button>
              ) : (
                <div className={look}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
