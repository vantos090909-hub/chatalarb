import type { ReactNode } from 'react';

interface Props {
  busy: boolean;
  /** Something is waiting to be saved. */
  dirty: boolean;
  label?: string;
  note: string | null;
  error: string | null;
  children?: ReactNode;
}

/** The save button of a long list of settings. It stays at the foot of the panel while the list moves. */
export function SaveBar({ busy, dirty, label = 'حفظ', note, error, children }: Props) {
  return (
    <div className="sticky -bottom-1.5 z-10 -mx-1.5 border-t border-line bg-deep px-3 pb-2.5 pt-2">
      {error && <p role="alert" className="pb-1.5 text-sm text-rose">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy || !dirty} className="btn btn-main min-w-28">{busy ? 'لحظة…' : label}</button>
        {children}
        {note && <p role="status" className="min-w-0 flex-1 text-sm text-soft">{note}</p>}
      </div>
    </div>
  );
}
