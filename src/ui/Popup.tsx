import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  label: string;
  onClose: () => void;
  /** Where the menu opens from; it is placed inside the nearest positioned parent. */
  className: string;
  children: ReactNode;
}

/** A menu over the page: closes on Escape or a press outside, and gives focus back to its button. */
export function Popup({ label, onClose, className, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // On the window: the focus leaves the menu when a pressed button becomes disabled.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    const opener = document.activeElement;
    ref.current?.focus();
    return () => {
      // A menu item that opened a window has already moved the focus there.
      if (opener instanceof HTMLElement && !document.querySelector('dialog[open]')) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-40" />
      <div
        ref={ref}
        role="group"
        aria-label={label}
        tabIndex={-1}
        className={`absolute z-50 animate-rise overflow-y-auto overscroll-contain rounded-xl border border-line bg-raise p-1 shadow-xl shadow-night outline-none ${className}`}
      >
        {children}
      </div>
    </>
  );
}

interface ItemProps {
  icon: typeof import('lucide-react').X;
  label: string;
  badge?: ReactNode;
  danger?: boolean;
  onClick: () => void;
}

export const MenuItem = ({ icon: Icon, label, badge, danger, onClick }: ItemProps) => (
  <li>
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start hover:bg-panel focus-visible:-outline-offset-2 ${danger ? 'text-rose' : ''}`}
    >
      <Icon aria-hidden="true" className={`size-5 shrink-0 ${danger ? '' : 'text-gold'}`} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge}
    </button>
  </li>
);
