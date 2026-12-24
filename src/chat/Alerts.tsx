import { AtSign, Bell, MessageCircle, MessageCircleQuestion, MessageSquareText, Sparkles, UserPlus, UserRoundCheck, X } from 'lucide-react';
import type { Toast } from '../lib/engine';
import { Words } from '../ui/PersonName';

const ICONS = { friend: UserRoundCheck, story: Sparkles, request: UserPlus, message: MessageCircle, talk: MessageCircleQuestion, mention: AtSign, comment: MessageSquareText, notice: Bell };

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
                <span className="min-w-0 py-2 leading-snug [overflow-wrap:anywhere]"><Words>{toast.text}</Words></span>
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
