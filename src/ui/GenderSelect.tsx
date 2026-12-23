import type { Gender } from '../../shared/types';

interface Props {
  value: Gender;
  onChange: (gender: Gender) => void;
  disabled?: boolean;
}

export const GenderSelect = ({ value, onChange, disabled }: Props) => (
  <select value={value ?? ''} disabled={disabled} onChange={(event) => onChange((event.target.value || null) as Gender)} className="field">
    <option value="">محايد</option>
    <option value="male">ذكر</option>
    <option value="female">أنثى</option>
  </select>
);
