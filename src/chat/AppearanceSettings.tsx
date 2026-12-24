import { Type, Volume2, VolumeX } from 'lucide-react';
import { can } from '../../shared/permissions';
import { AGE_MAX, AGE_MIN, COLORS, RELATIONS } from '../../shared/rules';
import type { Me, Relation, Settings } from '../../shared/types';
import { setClear, useClear } from '../lib/arabic';
import { colorOf } from '../lib/display';
import { FONTS, setTextLook, SIZES, useTextLook, type FontId, type SizeId } from '../lib/textLook';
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
  const allowed = can(me, 'colors');
  const clear = useClear();
  const look = useTextLook();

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

      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-soft">
          الخط
          <select value={look.font} onChange={(event) => setTextLook({ font: event.target.value as FontId })} className="field">
            {Object.entries(FONTS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-soft">
          الحجم
          <select value={look.size} onChange={(event) => setTextLook({ size: event.target.value as SizeId })} className="field">
            {Object.entries(SIZES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>

      <button type="button" role="switch" aria-checked={clear} onClick={() => setClear(!clear)} className="btn btn-quiet !mt-2 w-full !justify-start text-start">
        <Type className={`size-5 shrink-0 ${clear ? 'text-teal' : 'text-dim'}`} />
        <span className="min-w-0 flex-1">
          خط واضح، بلا زخرفة ثقيلة
          <span className="block text-xs text-soft">مع الخط والحجم على هذا الجهاز فقط. يبقى لقب المالك بزخرفته.</span>
        </span>
        <span className={`text-sm ${clear ? 'text-teal' : 'text-soft'}`}>{clear ? 'مفعّل' : 'متوقف'}</span>
      </button>

      <div className="rounded-xl bg-panel px-3.5 py-2.5" aria-label="معاينة">
        <PersonName person={me} className="text-sm font-bold" />
        <p style={{ color: colorOf(me, me.textColor) ?? undefined }}>هكذا تظهر رسائلك للجميع</p>
      </div>

      <Swatches label="لون اللقب" value={me.nameColor} busy={busy} locked={!allowed} onPick={(nameColor) => onChange({ nameColor })} />
      <Swatches label="لون الكتابة" value={me.textColor} busy={busy} locked={!allowed} onPick={(textColor) => onChange({ textColor })} />
      {!allowed && me.role !== 'guest' && <p className="text-sm text-soft">الألوان المميزة متوقفة الآن.</p>}
      {!allowed && me.role === 'guest' && (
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
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-soft">
          العمر
          <select value={me.age ?? ''} disabled={busy} onChange={(event) => onChange({ age: event.target.value ? Number(event.target.value) : null })} className="field">
            <option value="">لا أذكره</option>
            {Array.from({ length: AGE_MAX - AGE_MIN + 1 }, (_, index) => AGE_MIN + index).map((age) => <option key={age} value={age}>{age}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm text-soft">
          العلاقة
          <select value={me.relation ?? ''} disabled={busy} onChange={(event) => onChange({ relation: (event.target.value || null) as Relation | null })} className="field">
            <option value="">لا أذكرها</option>
            {Object.entries(RELATIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      <p className="!mt-2 text-sm text-soft">يظهر العلم وإشارة الجنس بجانب اسمك، والعمر والعلاقة في ملفك.</p>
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
