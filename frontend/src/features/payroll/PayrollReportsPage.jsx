import { useQuery } from '@tanstack/react-query';
import { BarSeries, Donut, LineSeries } from '../../components/Charts';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { Card, SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { money, moneyShort } from '../../lib/format';

const pct = (v) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${v}%`);

export default function PayrollReportsPage() {
  const q = useQuery({ queryKey: ['payroll', 'reports'], queryFn: () => api.get('/payroll/reports/summary') });
  return (
    <Page title="Payroll reports" eyebrow="Cost & compliance">
      <QueryState query={q} empty={(d) => !d.latestRun} emptyTitle="No processed payroll yet" emptyBody="Reports appear after the first payroll run is processed.">
        {(d) => (
          <>
            <div className="stat-grid">
              <StatCard label={`Net pay · ${d.latestRun.label}`} value={moneyShort(d.latestRun.totalNet)} sub={<StatusStamp status={d.latestRun.status} />} />
              <StatCard label="Employer cost" value={moneyShort(d.latestRun.totalEmployerCost)} sub={`${d.latestRun.employeesCount} employees`} />
              <StatCard label="Month-on-month" value={pct(d.momGrowth)} tone={d.momGrowth > 0 ? 'ochre' : 'approved'} />
              <StatCard label="Year-on-year" value={pct(d.yoyGrowth)} sub={d.yoyGrowth === null ? 'Needs 13 months of history' : undefined} />
              <StatCard label="Monthly CTC commitment" value={moneyShort(d.monthlyCtcCommitment)} sub="Current salary structures" />
            </div>
            <div className="dash-grid-2">
              <Card className="card-pad chart-card">
                <SectionLabel index="01">Payroll trend</SectionLabel>
                <LineSeries data={d.trend} x="label" lines={[{ key: 'gross', name: 'Gross' }, { key: 'net', name: 'Net' }, { key: 'employerCost', name: 'Employer cost' }]} format={moneyShort} />
              </Card>
              <Card className="card-pad chart-card">
                <SectionLabel index="02">Statutory liabilities · {d.latestRun.label}</SectionLabel>
                <Donut data={[
                  { name: 'PF (employee)', value: d.statutory.pfEmployee }, { name: 'PF (employer)', value: d.statutory.pfEmployer },
                  { name: 'ESI', value: d.statutory.esiEmployee + d.statutory.esiEmployer }, { name: 'Professional tax', value: d.statutory.professionalTax },
                  { name: 'TDS', value: d.statutory.tds },
                ].filter((x) => x.value > 0)} />
              </Card>
            </div>
            <Card className="card-pad chart-card mb-24">
              <SectionLabel index="03">Cost by department · {d.latestRun.label}</SectionLabel>
              <BarSeries data={d.departmentCost} x="department" bars={[{ key: 'gross', name: 'Gross' }, { key: 'employerCost', name: 'Employer cost' }]} format={moneyShort} />
            </Card>
            <SectionLabel index="04">Statutory remittances · {d.latestRun.label}</SectionLabel>
            <DataTable rowKey="item" rows={[
              { item: 'Provident Fund (EPFO)', employee: d.statutory.pfEmployee, employer: d.statutory.pfEmployer, due: '15th of next month (ECR)' },
              { item: 'ESI (ESIC)', employee: d.statutory.esiEmployee, employer: d.statutory.esiEmployer, due: '15th of next month' },
              { item: 'Professional Tax (state)', employee: d.statutory.professionalTax, employer: 0, due: 'As per state' },
              { item: 'TDS on salary (24Q)', employee: d.statutory.tds, employer: 0, due: '7th of next month' },
            ]} columns={[
              { key: 'item', label: 'Liability', render: (r) => <strong>{r.item}</strong> },
              { key: 'employee', label: 'Employee share', align: 'right', render: (r) => money(r.employee) },
              { key: 'employer', label: 'Employer share', align: 'right', render: (r) => money(r.employer) },
              { key: 'total', label: 'Total', align: 'right', render: (r) => <strong>{money(r.employee + r.employer)}</strong> },
              { key: 'due', label: 'Due' },
            ]} />
          </>
        )}
      </QueryState>
    </Page>
  );
}
