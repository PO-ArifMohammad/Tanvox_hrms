import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AreaSeries, BarSeries, Donut } from '../../components/Charts';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { Card, SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { ProgressBar } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { bytes, money, moneyShort, number } from '../../lib/format';

const uptime = (s) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  return h ? `${h}h ${m}m` : `${m}m`;
};

export default function SystemAnalyticsPage() {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['platform', 'analytics'], queryFn: () => api.get('/platform/analytics'), refetchInterval: 60_000 });
  return (
    <Page title="System analytics" eyebrow="Platform health & growth">
      <QueryState query={q}>
        {(d) => (
          <>
            <div className="stat-grid">
              <StatCard label="Companies" value={d.companies.total} sub={`${d.companies.ACTIVE} active · ${d.companies.TRIAL} trial · ${d.companies.SUSPENDED} suspended`} />
              <StatCard label="Monthly recurring revenue" value={moneyShort(d.mrr)} sub="Active subscriptions" tone="approved" />
              <StatCard label="Users" value={number(d.users.total)} sub={`${d.users.active30d} active in 30 days`} />
              <StatCard label="Employees managed" value={number(d.employees)} />
            </div>
            <div className="dash-grid-2">
              <Card className="card-pad chart-card">
                <SectionLabel index="01">Growth</SectionLabel>
                <AreaSeries data={d.growth} x="label" areas={[{ key: 'companies', name: 'Companies' }, { key: 'users', name: 'Users' }]} />
              </Card>
              <Card className="card-pad chart-card">
                <SectionLabel index="02">Plan mix</SectionLabel>
                <Donut data={d.plans.filter((p) => p.companies > 0).map((p) => ({ name: p.name, value: p.companies }))} />
              </Card>
            </div>

            <SectionLabel index="03">Service health · since last restart</SectionLabel>
            <div className="stat-grid">
              <StatCard label="Uptime" value={uptime(d.system.uptimeSeconds)} />
              <StatCard label="Requests served" value={number(d.system.requests)} sub={`${d.system.serverErrors} server errors`} />
              <StatCard label="Success rate" value={d.system.successRate === null ? '—' : `${d.system.successRate}%`} tone={d.system.successRate !== null && d.system.successRate < 99 ? 'clay' : 'approved'} />
              <StatCard label="Latency p50 / p95" value={d.system.latencyMs.p50 === null ? '—' : `${d.system.latencyMs.p50} / ${d.system.latencyMs.p95} ms`} sub={`${number(d.system.latencyMs.samples)} samples`} />
              <StatCard label="Document storage" value={bytes(d.system.storageBytes)} />
            </div>

            <div className="dash-grid-2">
              <Card className="card-pad chart-card">
                <SectionLabel index="04">Revenue by plan</SectionLabel>
                <BarSeries data={d.plans.map((p) => ({ name: p.name, revenue: p.monthlyPrice * p.companies }))} x="name" bars={[{ key: 'revenue', name: 'MRR' }]} format={moneyShort} />
              </Card>
              <Card className="card-pad">
                <SectionLabel index="05">Plans</SectionLabel>
                <DataTable rowKey="id" rows={d.plans} columns={[
                  { key: 'name', label: 'Plan', render: (p) => <strong>{p.name}</strong> },
                  { key: 'monthlyPrice', label: 'Price', align: 'right', render: (p) => money(p.monthlyPrice) },
                  { key: 'companies', label: 'Companies', align: 'right' },
                ]} />
              </Card>
            </div>

            <SectionLabel index="06">Seat utilisation</SectionLabel>
            <DataTable rows={d.utilisation} onRowClick={(c) => navigate(`/companies?open=${c.id}`)} columns={[
              { key: 'name', label: 'Company', sortable: true, render: (c) => <strong>{c.name}</strong> },
              { key: 'plan', label: 'Plan' },
              { key: 'status', label: 'Status', render: (c) => <StatusStamp status={c.status} /> },
              { key: 'users', label: 'Users', align: 'right' },
              { key: 'employees', label: 'Employees', align: 'right', render: (c) => (c.maxEmployees === null ? `${c.employees} · no limit` : `${c.employees} / ${c.maxEmployees}`) },
              { key: 'utilisation', label: 'Utilisation', sortable: true, render: (c) => c.maxEmployees !== null && <div style={{ minWidth: 140 }}><ProgressBar value={c.utilisation} tone={c.utilisation >= 90 ? 'clay' : undefined} /></div> },
            ]} />
          </>
        )}
      </QueryState>
    </Page>
  );
}
