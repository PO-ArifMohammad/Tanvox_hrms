import { useState } from 'react';
import { Card, SectionLabel } from '../../components/Primitives';
import { Button, Field, Select } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { MONTHS } from '../../lib/format';
import { useCompany, useSaveCompany } from './use-company';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function WorkTab() {
  const q = useCompany();
  return <QueryState query={q}>{(c) => <WorkForm c={c} />}</QueryState>;
}

function WorkForm({ c }) {
  const save = useSaveCompany('Attendance policy saved');
  const [f, setF] = useState({
    workStart: c.workStart, workEnd: c.workEnd, lateGraceMinutes: c.lateGraceMinutes, halfDayMinutes: c.halfDayMinutes, fullDayMinutes: c.fullDayMinutes, weeklyOffs: c.weeklyOffs ?? [0],
    fyStartMonth: c.fyStartMonth ?? 4,
  });
  const fyEnd = MONTHS[(f.fyStartMonth + 10) % 12];
  const half2 = MONTHS[(f.fyStartMonth + 5) % 12];
  const half1End = MONTHS[(f.fyStartMonth + 4) % 12];
  const num = (k) => (e) => setF({ ...f, [k]: Number(e.target.value) });
  const toggleDay = (d) => setF({ ...f, weeklyOffs: f.weeklyOffs.includes(d) ? f.weeklyOffs.filter((x) => x !== d) : [...f.weeklyOffs, d].sort() });
  return (
    <Card className="card-pad" style={{ maxWidth: 760 }}>
      <SectionLabel index="01">Shift &amp; attendance rules</SectionLabel>
      <div className="form-grid">
        <Field label="Shift starts"><input type="time" value={f.workStart} onChange={(e) => setF({ ...f, workStart: e.target.value })} /></Field>
        <Field label="Shift ends"><input type="time" value={f.workEnd} onChange={(e) => setF({ ...f, workEnd: e.target.value })} /></Field>
        <Field label="Late grace (minutes)" hint="Check-ins after start + grace are marked late."><input type="number" min="0" max="240" value={f.lateGraceMinutes} onChange={num('lateGraceMinutes')} /></Field>
        <Field label="Timezone"><input value={c.timezone} disabled /></Field>
        <Field label="Half-day threshold (minutes)" hint="Worked time below this is absent."><input type="number" min="60" max="720" value={f.halfDayMinutes} onChange={num('halfDayMinutes')} /></Field>
        <Field label="Full-day threshold (minutes)" hint="Worked time below this is a half day."><input type="number" min="120" max="900" value={f.fullDayMinutes} onChange={num('fullDayMinutes')} /></Field>
        <Field label="Weekly offs" full>
          <div className="inline">
            {DAYS.map((d, i) => (
              <button key={d} type="button" className={`chip-filter ${f.weeklyOffs.includes(i) ? 'is-active' : ''}`} onClick={() => toggleDay(i)}>{d.slice(0, 3)}</button>
            ))}
          </div>
        </Field>
      </div>
      <p className="muted">General Shift uses the times above. Each employee’s own shift (A, B or Night) is set on their profile and overrides these times for late marks.</p>
      <SectionLabel index="02">Financial year &amp; leave calendar</SectionLabel>
      <div className="form-grid">
        <Field label="Financial year starts in" hint="India: April. Leaves are credited for each half of the financial year.">
          <Select value={String(f.fyStartMonth)} onChange={(v) => setF({ ...f, fyStartMonth: Number(v) })} options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} />
        </Field>
        <Field label="Financial year">
          <input value={`${MONTHS[f.fyStartMonth - 1]} – ${fyEnd}`} disabled />
        </Field>
        <Field label="Leave periods" full>
          <input value={`${MONTHS[f.fyStartMonth - 1]} – ${half1End}  ·  ${half2} – ${fyEnd}`} disabled />
        </Field>
      </div>
      <p className="muted">Changes apply to attendance marked from now on; past records keep the status they were given. Changing the financial year start affects leave periods from the next period on — set it once before people start applying for leave.</p>
      <div className="inline" style={{ justifyContent: 'flex-end' }}>
        <Button loading={save.isPending} disabled={f.halfDayMinutes >= f.fullDayMinutes || f.weeklyOffs.length > 6} onClick={() => save.mutate(f)}>Save policy</Button>
      </div>
    </Card>
  );
}
