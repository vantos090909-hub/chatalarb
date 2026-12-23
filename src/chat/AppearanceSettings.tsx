import { Volume2, VolumeX } from 'lucide-react';
import { canUseColors, COLORS } from '../../shared/rules';
import type { Me, Settings } from '../../shared/types';
import { CountrySelect } from '../ui/CountrySelect';
import { GenderSelect } from '../ui/GenderSelect';
import { PersonName } from '../ui/PersonName';

interface Props {
  me: Me;
  busy: boolean;
  onChange: (change: Partial<Settings>) => void;
  onSignUp: () => void;
}

/** Name colour, writing colour, notification sound and country: the first thing in the settings. */
export function AppearanceSettings({ me, busy, onChange, onSignUp }: Props) {
  const allowed = canUseColors(me.role);

  return (
    <div className="space-y-5">
      <button
        type="button"
        role="switch"
        aria-checked={me.soundOn}
        disabled={busy}
        onClick={() => onChange({ soundOn: !me.soundOn })}
        className="btn btn-quiet w-full !justify-start disabled:!opacity-100"
      >
        {me.soundOn ? <Volume2 className="size-5 text-teal" /> : <VolumeX className="size-5 text-dim" />}
        صوت الإشعارات
        <span className={`ms-auto text-sm ${me.soundOn ? 'text-teal' : 'text-soft'}`}>{me.soundOn ? 'يعمل' : 'مكتوم'}</span>
      </button>

      <div className="rounded-xl bg-panel px-3.5 py-2.5" aria-label="معاينة">
        <PersonName person={me} className="text-sm font-bold" />
        <p style={{ color: me.textColor ?? undefined }}>هكذا تظهر رسائلك للجميع</p>
      </div>

      <Swatches label="لون اللقب" value={me.nameColor} busy={busy} locked={!allowed} onPick={(nameColor) => onChange({ nameColor })} />
      <Swatches label="لون الكتابة" value={me.textColor} busy={busy} locked={!allowed} onPick={(textColor) => onChange({ textColor })} />
      {!allowed && (
        <p className="text-sm leading-relaxed text-soft">
          الألوان وزخرفة الاسم للأعضاء المسجلين.{' '}
          <button type="button" onClick={onSignUp} className="text-teal underline underline-offset-4">
            سجّل حساباً مجاناً
          </button>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-soft">
          البلد
          <CountrySelect value={me.country} disabled={busy} onChange={(country) => onChange({ country })} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-soft">
          الجنس
          <GenderSelect value={me.gender} disabled={busy} onChange={(gender) => onChange({ gender })} />
        </label>
      </div>
      <p className="!mt-2 text-sm text-soft">يظهر العلم وإشارة الجنس بجانب اسمك.</p>
    </div>
  );
}

interface SwatchesProps {
  label: string;
  value: string | null;
  busy: boolean;
  locked: boolean;
  onPick: (color: string | null) => void;
}

function Swatches({ label, value, busy, locked, onPick }: SwatchesProps) {
  const options: { value: string | null; name: string }[] = [{ value: null, name: 'اللون الأصلي' }, ...COLORS];
  return (
    <fieldset disabled={busy || locked} className={locked ? 'opacity-45' : ''}>
      <legend className="mb-1 text-sm text-soft">{label}</legend>
      <div className="flex flex-wrap">
        {options.map((option) => (
          <button
            key={option.name}
            type="button"
            aria-pressed={value === option.value}
            aria-label={`${label}: ${option.name}`}
            title={option.name}
            onClick={() => onPick(option.value)}
            className="grid size-11 place-items-center rounded-full"
          >
            <span
              className={`size-7 rounded-full ${value === option.value ? 'ring-2 ring-ink ring-offset-2 ring-offset-deep' : ''} ${
                option.value ? '' : 'border border-dim bg-[linear-gradient(135deg,transparent_46%,var(--color-dim)_46%,var(--color-dim)_54%,transparent_54%)]'
              }`}
              style={{ backgroundColor: option.value ?? undefined }}
            />
          </button>
        ))}
      </div>
    </fieldset>
  );
}
