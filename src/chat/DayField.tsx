import type { ReactNode } from 'react';
import { dayFromNow } from '../lib/dates';

export const periodChip = (on: boolean) =>
  `min-h-9 rounded-full border px-3 text-sm ${on ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'}`;

const PERIODS = [
  { days: 7, label: 'أسبوع' },
  { days: 30, label: 'شهر' },
  { days: 90, label: '3 أشهر' },
  { days: 365, label: 'سنة' },
];

interface DayFieldProps {
  label: string;
  value: string;
  onChange: (day: string) => void;
  required?: boolean;
  children?: ReactNode;
}

/** An end date, with the usual periods one press away. */
export function DayField({ label, value, onChange, required, children }: DayFieldProps) {
  return (
    <div className="space-y-2">
      <label className="flex flex-col gap-1 text-sm text-soft">
        {label}
        <input type="date" required={required} min={dayFromNow(0)} value={value} onChange={(event) => onChange(event.target.value)} className="field" />
      </label>
      <div className="flex flex-wrap gap-1">
        {PERIODS.map(({ days, label: name }) => {
          const day = dayFromNow(days);
          return (
            <button key={days} type="button" aria-pressed={value === day} onClick={() => onChange(day)} className={periodChip(value === day)}>
              {name}
            </button>
          );
        })}
        {children}
      </div>
    </div>
  );
}
