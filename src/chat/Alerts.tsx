import { useState } from 'react';
import { AtSign, Bell, Megaphone, MessageCircle, MessageCircleQuestion, Sparkles, UserPlus, UserRoundCheck, X } from 'lucide-react';
import type { Announcement } from '../../shared/types';
import type { Toast } from '../lib/engine';

const DISMISSED_KEY = 'chat-announcement-dismissed';

/** The administration's message, above everything else until the reader closes it. */
export function AnnouncementBanner({ announcement }: { announcement: Announcement | null }) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY));
  // The live region stays mounted: screen readers announce text added to it, not a region that appears with text.
  const shown = announcement && announcement.id !== dismissed ? announcement : null;
  return (
    <div role="status" aria-label="إشعار عام" className="shrink-0">
      {shown && (
        <div className="flex animate-rise items-center gap-3 bg-gold ps-4 text-night">
          <Megaphone aria-hidden="true" className="size-5 shrink-0" />
          <p className="max-h-24 min-w-0 flex-1 overflow-y-auto py-2 font-medium leading-snug [overflow-wrap:anywhere]">{shown.text}</p>
          <button
            type="button"
            aria-label="إغلاق الإشعار"
            onClick={() => {
              localStorage.setItem(DISMISSED_KEY, shown.id);
              setDismissed(shown.id);
            }}
            className="grid size-11 shrink-0 place-items-center rounded-lg focus-visible:outline-night"
          >
            <X className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}

const ICONS = { friend: UserRoundCheck, story: Sparkles, request: UserPlus, message: MessageCircle, talk: MessageCircleQuestion, mention: AtSign, notice: Bell };

interface ToastsProps {
  toasts: Toast[];
  onOpen: (toast: Toast) => void;
  onDismiss: (id: number) => void;
}

/** News about friends, messages and mentions, just below the header. */
export function Toasts({ toasts, onOpen, onDismiss }: ToastsProps) {
  return (
    <div className="relative z-50 h-0">
      <ul role="status" className="absolute inset-x-3 top-2 mx-auto max-w-sm space-y-2">
        {toasts.map((toast) => {
          const Icon = ICONS[toast.kind];
          return (
            <li key={toast.id} className="flex animate-rise items-center rounded-xl border border-teal/60 bg-raise shadow-lg shadow-night">
              <button type="button" onClick={() => onOpen(toast)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl ps-4 text-start">
                <Icon aria-hidden="true" className="size-5 shrink-0 text-teal" />
                <span className="min-w-0 py-2 leading-snug [overflow-wrap:anywhere]">{toast.text}</span>
              </button>
              <button type="button" aria-label="إغلاق" onClick={() => onDismiss(toast.id)} className="icon-btn">
                <X className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
