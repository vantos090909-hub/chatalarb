import { useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import type { Announcement } from '../../shared/types';
import { Badge } from '../ui/Badge';
import { Words } from '../ui/PersonName';

const KEY = 'chat-news-hidden';

/** One thin line with the newest unread public notice. Pressing it opens the list; closing it hides that notice only. */
export function NewsStrip({ news, count, onOpen }: { news: Announcement | null; count: number; onOpen: () => void }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(KEY));
  if (!news || news.id === hidden) return null;
  return (
    <div role="status" className="flex h-8 shrink-0 items-center border-b border-gold/40 bg-gold-deep/70 text-sm short:hidden">
      <button type="button" onClick={onOpen} aria-label={`إشعار عام: ${news.text}`} className="flex h-full min-w-0 flex-1 items-center gap-2 ps-3 text-start focus-visible:-outline-offset-2">
        <Megaphone aria-hidden="true" className="size-4 shrink-0 text-gold" />
        <span className="name-line flex-1"><Words>{news.text}</Words></span>
        {count > 1 && <Badge urgent count={count} />}
      </button>
      <button
        type="button"
        aria-label="إخفاء الإعلان"
        onClick={() => {
          localStorage.setItem(KEY, news.id);
          setHidden(news.id);
        }}
        className="icon-btn !size-8"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
