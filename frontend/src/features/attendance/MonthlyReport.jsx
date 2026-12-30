import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import DataTable from '../../components/DataTable';
import StatusStamp from '../../components/StatusStamp';
import { Button, ChipFilter } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api, download } from '../../lib/api';
import { date, hours, MONTHS } from '../../lib/format';
import { label } from '../../lib/labels';
import { useMonth } from './use-month';
import MonthNav from './MonthNav';

export default function MonthlyReport() {
  const m = useMonth();
  const [group, setGroup] = useState('');
  const [detail, setDetail] = useState(null);
  const params = { year: m.year, month: m.month, ...(group ? { group } : {}) };
  const suffix = `${group ? `${group}-` : ''}${m.year}-${String(m.month).padStart(2, '0')}`;
  const q = useQuery({ queryKey: ['attendance', 'report', m.year, m.month, group], queryFn: () => api.get('/attendance/report', params) });
  return (
    <>
      <div className="page-toolbar">
        <div className="page-toolbar__filters">
          <MonthNav m={m} />
          <ChipFilter value={group} onChange={setGroup} options={[{ value: '', label: 'Everyone' }, { value: 'employees', label: 'Employees' }, { value: 'management', label: 'Management' }]} />
        </div>
        <div className="page-toolbar__filters">
          <Button variant="ghost" onClick={() => download('/attendance/report/export', `attendance-summary-${suffix}.csv`, params)}><Download size={14} /> Summary CSV</Button>
          <Button variant="ghost" onClick={() => download('/attendance/report/export-detailed', `attendance-check-in-out-${suffix}.csv`, params)}><Download size={14} /> Check-in/out CSV</Button>
        </div>
      </div>
      <QueryState query={q}>
        {(d) => (
          <>
            <p className="muted">{d.workingDays} working days in {MONTHS[d.month - 1]} {d.year}. Click a person to see their daily check-in and check-out times.</p>
            <DataTable rowKey="employeeId" rows={d.rows} onRowClick={setDetail} columns={[
              { key: 'code', label: 'ID', mono: true, sortable: true },
              { key: 'name', label: 'Employee', sortable: true },
              { key: 'department', label: 'Department', sortable: true },
              { key: 'designation', label: 'Designation', sortable: true },
              { key: 'shift', label: 'Shift', render: (r) => label(r.shift) },
              { key: 'present', label: 'Present', align: 'right', sortable: true },
              { key: 'late', label: 'Late', align: 'right', sortable: true },
              { key: 'halfDays', label: 'Half days', align: 'right', sortable: true },
              { key: 'onLeave', label: 'Leave', align: 'right', sortable: true },
              { key: 'wfh', label: 'WFH', align: 'right', sortable: true },
              { key: 'absent', label: 'Absent', align: 'right', sortable: true, render: (r) => <span className={r.absent ? 'text-clay' : ''}>{r.absent}</span> },
              { key: 'avgWorkMinutes', label: 'Avg hrs', align: 'right', mono: true, sortable: true, render: (r) => hours(r.avgWorkMinutes) },
            ]} />
          </>
        )}
      </QueryState>
      {detail && (
        <Modal title={`${detail.name} · ${MONTHS[m.month - 1]} ${m.year}`} size="wide" onClose={() => setDetail(null)}>
          <p className="muted" style={{ marginTop: 0 }}>{detail.code} · {detail.designation} · {label(detail.shift)}</p>
          <DataTable rowKey="date" rows={detail.days.filter((x) => x.status !== 'UPCOMING')} columns={[
            { key: 'date', label: 'Date', render: (x) => date(x.date) },
            { key: 'checkIn', label: 'Check-in', mono: true, render: (x) => x.checkIn ?? '—' },
            { key: 'checkOut', label: 'Check-out', mono: true, render: (x) => x.checkOut ?? '—' },
            { key: 'workMinutes', label: 'Hours', align: 'right', mono: true, render: (x) => (x.workMinutes ? hours(x.workMinutes) : '—') },
            { key: 'status', label: 'Status', render: (x) => <StatusStamp status={x.status} /> },
          ]} />
        </Modal>
      )}
    </>
  );
}
