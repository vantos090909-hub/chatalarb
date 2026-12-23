import { COUNTRIES } from '../../shared/countries';

interface Props {
  value: string | null;
  onChange: (country: string | null) => void;
  disabled?: boolean;
}

export function CountrySelect({ value, onChange, disabled }: Props) {
  const options = (arab: boolean) =>
    COUNTRIES.filter((country) => country.arab === arab).map(({ code, name }) => (
      <option key={code} value={code}>
        {name}
      </option>
    ));
  return (
    <select value={value ?? ''} disabled={disabled} onChange={(event) => onChange(event.target.value || null)} className="field">
      <option value="">بلا علم</option>
      <optgroup label="الدول العربية">{options(true)}</optgroup>
      <optgroup label="دول أخرى">{options(false)}</optgroup>
    </select>
  );
}
