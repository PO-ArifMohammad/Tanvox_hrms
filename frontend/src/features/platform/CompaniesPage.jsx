import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import StatusStamp from '../../components/StatusStamp';
import { Button, ChipFilter, Pagination, ProgressBar, SearchInput } from '../../components/ui/Controls';
import CredentialsModal from '../../components/ui/CredentialsModal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { date } from '../../lib/format';
import { label } from '../../lib/labels';
import RegisterWizard from './RegisterWizard';
import CompanyModal from './CompanyModal';

export default function CompaniesPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [registering, setRegistering] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const q = useQuery({ queryKey: ['platform', 'companies', status, search, page], queryFn: () => api.get('/platform/companies', { status, search, page, pageSize: 25 }), placeholderData: (p) => p });
  const openId = params.get('open');

  return (
    <Page title="Companies" eyebrow="Tenants" actions={<Button onClick={() => setRegistering(true)}><Plus size={14} /> Register company</Button>}>
      <div className="page-toolbar">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search name, code or email" />
        <ChipFilter value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={['', 'ACTIVE', 'TRIAL', 'SUSPENDED'].map((s) => ({ value: s, label: s ? label(s) : 'All' }))} />
      </div>
      <QueryState query={q}>
        {(d) => (
          <>
            <DataTable rows={d.items} onRowClick={(c) => setParams({ open: c.id })} empty="No companies match." columns={[
              { key: 'code', label: 'Code', mono: true },
              { key: 'name', label: 'Company', render: (c) => <><strong>{c.name}</strong><div className="muted">{c.email}</div></> },
              { key: 'plan', label: 'Plan', render: (c) => c.plan?.name },
              { key: 'employees', label: 'Seats', render: (c) => (
                <div style={{ minWidth: 120 }}>
                  <span className="mono">{c.employeeCount}{c.noSubscription ? ' · no limit' : `/${c.plan?.maxEmployees}`}</span>
                  {!c.noSubscription && <ProgressBar value={Math.min(100, Math.round((c.employeeCount / (c.plan?.maxEmployees || 1)) * 100))} tone={c.employeeCount >= c.plan?.maxEmployees ? 'clay' : undefined} />}
                </div>
              ) },
              { key: 'state', label: 'State' },
              { key: 'createdAt', label: 'Joined', render: (c) => date(c.createdAt) },
              { key: 'status', label: 'Status', render: (c) => <>{<StatusStamp status={c.status} />}{c.status === 'TRIAL' && c.trialEndsAt && <div className="muted">ends {date(c.trialEndsAt)}</div>}</> },
            ]} />
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryState>
      {registering && <RegisterWizard onClose={() => setRegistering(false)} onDone={(res) => { setRegistering(false); setCredentials(res); }} />}
      {credentials && (
        <CredentialsModal
          title={`${credentials.company.name} is set up`}
          email={credentials.admin.email}
          password={credentials.admin.tempPassword}
          note={`CEO ${credentials.admin.employeeCode} must change this password at first sign-in, then creates the CFO, COO, CTO and CIO logins. Share it securely — it is not shown again.`}
          onClose={() => setCredentials(null)}
        />
      )}
      {openId && <CompanyModal id={openId} onClose={() => setParams({})} />}
    </Page>
  );
}
