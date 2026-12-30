import { Select } from '../../components/ui/Controls';

export default function PeriodPicker({ periods, value, onChange }) {
  if (!periods) return null;
  return <Select className="select-sm" value={String(value ?? '')} onChange={(v) => onChange(Number(v))} options={periods.periods.map((p) => ({ value: String(p.key), label: `${p.label}${p.key === periods.current ? ' (current)' : ''}` }))} />;
}
