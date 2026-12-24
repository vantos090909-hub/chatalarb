interface Props {
  label: string;
  hint?: string;
  on: boolean;
  disabled?: boolean;
  /** For long lists of switches. */
  small?: boolean;
  onChange: (on: boolean) => void;
}

/** A setting that is on or off. The whole row can be pressed. */
export function Switch({ label, hint, on, disabled = false, small, onChange }: Props) {
  return (
    <label className={`relative flex cursor-pointer items-center gap-3 border-b border-line ${small ? 'min-h-9 py-1' : 'py-3'}`}>
      <span className={`min-w-0 flex-1 ${small ? 'text-sm leading-snug' : ''}`}>
        <span className="block font-medium">{label}</span>
        {hint && <span className={`block text-soft ${small ? 'text-xs' : 'text-sm'}`}>{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`relative shrink-0 rounded-full bg-raise transition-colors after:absolute after:rounded-full after:bg-soft after:transition-transform peer-checked:bg-teal peer-checked:after:bg-night peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal ${
          small
            ? 'h-5 w-9 after:start-0.5 after:top-0.5 after:size-4 peer-checked:after:-translate-x-4'
            : 'h-7 w-12 after:start-1 after:top-1 after:size-5 peer-checked:after:-translate-x-5'
        }`}
      />
    </label>
  );
}
