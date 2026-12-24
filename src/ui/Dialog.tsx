import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { errorText } from '../lib/api';
import { Words } from './PersonName';

/** A native modal dialog: a sheet from the bottom on phones, a centred card on larger screens. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => event.target === event.currentTarget && onClose()}
      className="mx-auto mb-0 mt-auto max-h-[calc(var(--app-height,100dvh)-1.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-deep p-0 text-ink sm:mb-auto sm:rounded-2xl"
    >
      <div className="animate-rise pb-[env(safe-area-inset-bottom)]">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-deep ps-4 pe-2">
          <h2 className="py-2 text-base font-bold text-gold">{title}</h2>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="إغلاق">
            <X className="size-5" />
          </button>
        </header>
        <div className="p-4">{children}</div>
      </div>
    </dialog>
  );
}

interface ConfirmProps {
  title: string;
  text: string;
  action: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({ title, text, action, onConfirm, onClose }: ConfirmProps) {
  const { busy, error, run } = useAction();
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="leading-relaxed text-soft"><Words>{text}</Words></p>
      <ErrorLine>{error}</ErrorLine>
      <div className="mt-5 flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(async () => { await onConfirm(); onClose(); })}
          className="btn btn-danger flex-1"
        >
          {busy ? 'لحظة…' : action}
        </button>
        <button type="button" onClick={onClose} className="btn btn-quiet flex-1">
          تراجع
        </button>
      </div>
    </Dialog>
  );
}

export function ErrorLine({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-3 text-sm text-rose">
      {children}
    </p>
  );
}

/** Runs one request at a time and keeps its error message for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}
