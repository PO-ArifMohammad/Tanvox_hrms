import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import { Button } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { useSave } from '../../lib/use-save';
import { usePeriods } from './use-periods';
import PeriodPicker from './PeriodPicker';

export function Allocation() {
  const periods = usePeriods();
  const [period, setPeriod] = useState(null);
  const current = period ?? periods.data?.current;
  const q = useQuery({ queryKey: ['leave', 'allocations', current], queryFn: () => api.get('/leave/allocations', { period: current }), enabled: !!current });
  const [draft, setDraft] = useState({});
  const save = useSave(() => api.put('/leave/allocations', {
      period: current,
      items: (q.data ?? []).filter((t) => !t.unlimited).map((t) => ({ leaveTypeId: t.leaveTypeId, days: Number(draft[t.leaveTypeId] ?? t.days) })),
    }), {
    refresh: [['leave']],
    message: 'Leave allocation saved — balances updated',
    onDone: () => setDraft({}),
  });
  const valid = Object.values(draft).every((v) => v !== '' && Number(v) >= 0 && Number(v) * 2 === Math.round(Number(v) * 2));
  return (
    <>
      <div className="page-toolbar">
        <PeriodPicker periods={periods.data} value={current} onChange={(v) => { setPeriod(v); setDraft({}); }} />
        <Button loading={save.isPending} disabled={!Object.keys(draft).length || !valid} onClick={() => save.mutate()}>Save allocation</Button>
      </div>
      <p className="muted">Set how many days of each leave type everyone gets for this half-year. People who join mid-period get a pro-rated share; unused days carry forward where the leave type allows it.</p>
      <QueryState query={q}>
        {(rows) => (
          <DataTable rowKey="leaveTypeId" rows={rows} columns={[
            { key: 'code', label: 'Code', mono: true },
            { key: 'name', label: 'Leave type' },
            { key: 'annualQuota', label: 'Yearly quota', align: 'right', render: (t) => (t.unlimited ? 'Unlimited' : t.annualQuota) },
            { key: 'days', label: 'Days this half-year', align: 'right', render: (t) => (t.unlimited ? '—' : (
              <input type="number" min="0" max="183" step="0.5" style={{ width: 90, textAlign: 'right' }} value={draft[t.leaveTypeId] ?? t.days} onChange={(e) => setDraft({ ...draft, [t.leaveTypeId]: e.target.value })} />
            )) },
            { key: 'isSet', label: '', render: (t) => !t.unlimited && <span className="muted">{t.isSet ? 'set by HR' : 'default (half of yearly)'}</span> },
          ]} />
        )}
      </QueryState>
    </>
  );
}
