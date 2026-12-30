import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CheckCircle2, Cog, Download, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { Card, SectionLabel, StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, Field, Person, Select, Tabs } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api, download } from '../../lib/api';
import { dateTime, fullName, money, moneyShort, MONTHS } from '../../lib/format';
import { stepClass } from '../../lib/tone';
import { useSave } from '../../lib/use-save';
import PayslipView from './PayslipView';

const period = (r) => `${MONTHS[r.month - 1]} ${r.year}`;

export default function PayrollPage() {
  const { can } = useAuth();
  const [tab, setTab] = useState('runs');
  return (
    <Page title="Payroll" eyebrow="Salary processing · Indian statutory compliance">
      <Tabs active={tab} onChange={setTab} tabs={[
        { key: 'runs', label: 'Payroll runs' },
        can(P.PayrollSettings) && { key: 'settings', label: 'Settings' },
      ]} />
      {tab === 'runs' ? <Runs /> : <PayrollSettings />}
    </Page>
  );
}

function Runs() {
  const { can } = useAuth();
  const [open, setOpen] = useState(null);
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['payroll', 'runs'], queryFn: () => api.get('/payroll/runs') });
  return (
    <>
      <div className="page-toolbar">
        <span className="muted">Lifecycle: Draft → Processed (HR) → Approved (CEO/CFO) → Disbursed. The person who processes a run cannot approve it.</span>
        {can(P.PayrollProcess) && <Button onClick={() => setCreating(true)}><Plus size={14} /> New payroll run</Button>}
      </div>
      <QueryState query={q} empty={(d) => !d.length} emptyTitle="No payroll runs yet" emptyBody="Create a run for a month to compute payslips.">
        {(runs) => (
          <DataTable rows={runs} onRowClick={(r) => setOpen(r.id)} columns={[
            { key: 'code', label: 'Run', mono: true },
            { key: 'period', label: 'Period', render: (r) => <strong>{period(r)}</strong>, sortable: true, sortValue: (r) => r.year * 100 + r.month },
            { key: 'status', label: 'Status', render: (r) => <StatusStamp status={r.status} /> },
            { key: 'employeesCount', label: 'Employees', align: 'right' },
            { key: 'totalGross', label: 'Gross', align: 'right', render: (r) => money(r.totalGross) },
            { key: 'totalDeductions', label: 'Deductions', align: 'right', render: (r) => money(r.totalDeductions) },
            { key: 'totalNet', label: 'Net pay', align: 'right', render: (r) => <strong>{money(r.totalNet)}</strong> },
            { key: 'totalEmployerCost', label: 'Employer cost', align: 'right', render: (r) => money(r.totalEmployerCost) },
          ]} />
        )}
      </QueryState>
      {creating && <CreateRunModal onClose={() => setCreating(false)} onCreated={(r) => { setCreating(false); setOpen(r.id); }} />}
      {open && <RunModal id={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function CreateRunModal({ onClose, onCreated }) {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - (now.getDate() < 20 ? 1 : 0), 1);
  const [ym, setYm] = useState({ year: prev.getFullYear(), month: prev.getMonth() + 1 });
  const [error, setError] = useState(null);
  const save = useSave(() => api.post('/payroll/runs', ym), {
    refresh: [['payroll']],
    onDone: (r) => onCreated(r),
    onError: (e) => setError(e.message),
  });
  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];
  return (
    <Modal title="New payroll run" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} onClick={() => save.mutate()}>Create draft</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Month"><Select value={String(ym.month)} onChange={(v) => setYm({ ...ym, month: Number(v) })} options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} /></Field>
        <Field label="Year"><Select value={String(ym.year)} onChange={(v) => setYm({ ...ym, year: Number(v) })} options={years.map(String)} /></Field>
      </div>
      <p className="muted">The draft is empty until you process it. Processing uses salary structures, attendance, approved leave, tax declarations and approved expense claims.</p>
    </Modal>
  );
}

const STEPS = ['DRAFT', 'PROCESSED', 'APPROVED', 'DISBURSED'];
const STEP_TIME = { PROCESSED: 'processedAt', APPROVED: 'approvedAt', DISBURSED: 'disbursedAt' };
const STEP_LABELS = { DRAFT: 'Draft created', PROCESSED: 'Processed by HR', APPROVED: 'Approved by CEO/CFO', DISBURSED: 'Salaries disbursed' };

function actionMessage(result, action) {
  switch (action) {
    case 'process':
      return `Processed ${result?.run?.employeesCount ?? ''} payslips`;
    case 'approve':
      return 'Payroll approved';
    case 'disburse':
      return 'Marked as disbursed — employees notified';
    case 'delete':
      return 'Payroll run deleted';
    default:
      return 'Saved';
  }
}

function RunModal({ id, onClose }) {
  const { can } = useAuth();
  const [warnings, setWarnings] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [slip, setSlip] = useState(null);
  const q = useQuery({ queryKey: ['payroll', 'runs', id], queryFn: () => api.get(`/payroll/runs/${id}`) });

  const act = useSave((action) => (action === 'delete' ? api.del(`/payroll/runs/${id}`) : api.post(`/payroll/runs/${id}/${action}`)), {
    refresh: [['payroll'], ['dashboard']],
    message: actionMessage,
    onDone: (res, action) => {
      switch (action) {
        case 'process':
          return setWarnings(res?.warnings ?? []);
        case 'delete':
          return onClose();
        default:
          return undefined;
      }
    },
  });

  return (
    <Modal title={q.data ? `Payroll — ${period(q.data)}` : 'Payroll run'} size="xl" onClose={onClose}>
      <QueryState query={q}>
        {(run) => {
          const idx = STEPS.indexOf(run.status);
          const fname = `${run.year}-${String(run.month).padStart(2, '0')}`;
          return (
            <>
              <div className="run-head">
                <ol className="payroll-steps">
                  {STEPS.map((s, i) => (
                    <li key={s} className={stepClass(i, idx)}>
                      <span className="payroll-steps__dot" />
                      <span>{STEP_LABELS[s]}<br /><span className="muted">{run[STEP_TIME[s]] ? dateTime(run[STEP_TIME[s]]) : ''}</span></span>
                    </li>
                  ))}
                </ol>
                <div>
                  <div className="stat-grid">
                    <StatCard label="Employees" value={run.employeesCount} />
                    <StatCard label="Gross" value={moneyShort(run.totalGross)} />
                    <StatCard label="Net pay" value={moneyShort(run.totalNet)} tone="approved" />
                    <StatCard label="Employer cost" value={moneyShort(run.totalEmployerCost)} sub={run.totalReimbursements ? `incl. ${money(run.totalReimbursements)} reimbursements in net` : undefined} />
                  </div>
                  <div className="inline">
                    {['DRAFT', 'PROCESSED'].includes(run.status) && can(P.PayrollProcess) && (
                      <Button loading={act.isPending && act.variables === 'process'} onClick={() => act.mutate('process')}><Cog size={14} /> {run.status === 'DRAFT' ? 'Process payroll' : 'Re-process'}</Button>
                    )}
                    {run.status === 'PROCESSED' && can(P.PayrollApprove) && (
                      <Button onClick={() => setConfirm('approve')}><CheckCircle2 size={14} /> Approve</Button>
                    )}
                    {run.status === 'APPROVED' && can(P.PayrollDisburse) && (
                      <Button onClick={() => setConfirm('disburse')}><Banknote size={14} /> Mark disbursed</Button>
                    )}
                    {run.status !== 'DRAFT' && (
                      <Button variant="ghost" onClick={() => download(`/payroll/runs/${id}/export/register`, `salary-register-${fname}.csv`)}><Download size={14} /> Salary register</Button>
                    )}
                    {['APPROVED', 'DISBURSED'].includes(run.status) && can(P.PayrollDisburse, P.PayrollApprove) && (
                      <Button variant="ghost" onClick={() => download(`/payroll/runs/${id}/export/bank`, `bank-transfer-${fname}.csv`)}><Download size={14} /> Bank file</Button>
                    )}
                    {run.status !== 'DRAFT' && can(P.PayrollProcess) && (
                      <Button variant="ghost" onClick={() => download(`/payroll/runs/${id}/export/pf-ecr`, `pf-ecr-${fname}.csv`)}><Download size={14} /> PF ECR</Button>
                    )}
                    {run.status !== 'DISBURSED' && can(P.PayrollProcess) && (
                      <Button variant="danger" onClick={() => setConfirm('delete')}><Trash2 size={14} /> Delete</Button>
                    )}
                  </div>
                </div>
              </div>

              {warnings.length > 0 && (
                <div className="banner banner--ochre" style={{ display: 'block' }}>
                  <strong>Check before approval:</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                </div>
              )}

              {run.payslips?.length ? (
                <DataTable rows={run.payslips} onRowClick={(s) => setSlip(s.id)} columns={[
                  { key: 'employee', label: 'Employee', sortable: true, sortValue: (s) => fullName(s.employee), render: (s) => <Person name={fullName(s.employee)} sub={`${s.employee.code} · ${s.employee.department?.name ?? ''}`} /> },
                  { key: 'paidDays', label: 'Paid days', align: 'right', render: (s) => <>{s.paidDays}{s.lopDays ? <span className="text-clay"> (−{s.lopDays})</span> : ''}</> },
                  { key: 'gross', label: 'Gross', align: 'right', sortable: true, render: (s) => money(s.gross) },
                  { key: 'pfEmployee', label: 'PF', align: 'right', render: (s) => money(s.pfEmployee) },
                  { key: 'esiEmployee', label: 'ESI', align: 'right', render: (s) => money(s.esiEmployee) },
                  { key: 'professionalTax', label: 'PT', align: 'right', render: (s) => money(s.professionalTax) },
                  { key: 'tds', label: 'TDS', align: 'right', sortable: true, render: (s) => money(s.tds) },
                  { key: 'reimbursements', label: 'Reimb.', align: 'right', render: (s) => (s.reimbursements ? money(s.reimbursements) : '—') },
                  { key: 'net', label: 'Net', align: 'right', sortable: true, render: (s) => <strong>{money(s.net)}</strong> },
                ]} />
              ) : (
                <div className="page-state">This run hasn’t been processed yet.</div>
              )}

              {confirm && (
                <ConfirmDialog
                  title={{ approve: 'Approve payroll', disburse: 'Confirm disbursal', delete: 'Delete payroll run' }[confirm]}
                  message={{
                    approve: `Approve ${period(run)} for ${run.employeesCount} employees — net ${money(run.totalNet)}? HR can then disburse it.`,
                    disburse: `Confirm salaries for ${period(run)} (${money(run.totalNet)}) have been transferred. Employees will be notified and payslips published; approved expense claims are marked reimbursed.`,
                    delete: `Delete the ${period(run)} run and all its payslips? Linked expense claims return to “approved”.`,
                  }[confirm]}
                  confirmLabel={{ approve: 'Approve', disburse: 'Mark disbursed', delete: 'Delete run' }[confirm]}
                  danger={confirm === 'delete'}
                  onConfirm={() => act.mutateAsync(confirm)}
                  onClose={() => setConfirm(null)}
                />
              )}
              {slip && <PayslipModal id={slip} onClose={() => setSlip(null)} />}
            </>
          );
        }}
      </QueryState>
    </Modal>
  );
}

export function PayslipModal({ id, onClose }) {
  const q = useQuery({ queryKey: ['payroll', 'payslips', id], queryFn: () => api.get(`/payroll/payslips/${id}`) });
  return (
    <Modal title="Payslip" size="wide" onClose={onClose}>
      <QueryState query={q}>{(s) => <PayslipView slip={s} />}</QueryState>
    </Modal>
  );
}

function PayrollSettings() {
  const qc = useQueryClient();
  const toast = useToast();
  const { company } = useAuth();
  const q = useQuery({ queryKey: ['payroll', 'config'], queryFn: () => api.get('/payroll/config') });
  return (
    <QueryState query={q}>
      {(cfg) => <SettingsForm cfg={cfg} state={company?.state} onSaved={() => { qc.invalidateQueries({ queryKey: ['payroll', 'config'] }); toast.success('Payroll settings saved'); }} />}
    </QueryState>
  );
}

function SettingsForm({ cfg, onSaved }) {
  const [f, setF] = useState({
    basicPercentOfGross: cfg.basicPercentOfGross, hraPercentOfBasic: cfg.hraPercentOfBasic, pfEnabled: cfg.pfEnabled, pfCapAtCeiling: cfg.pfCapAtCeiling,
    esiEnabled: cfg.esiEnabled, ptEnabled: cfg.ptEnabled, lopForAbsence: cfg.lopForAbsence, payDay: cfg.payDay,
  });
  const save = useSave(() => api.patch('/payroll/config', f), { onDone: onSaved });
  const num = (k) => (e) => setF({ ...f, [k]: Number(e.target.value) });
  const chk = (k) => (e) => setF({ ...f, [k]: e.target.checked });
  return (
    <div className="dash-grid-2">
      <Card className="card-pad">
        <SectionLabel index="01">Salary structure defaults</SectionLabel>
        <div className="form-grid">
          <Field label="Basic (% of gross)" hint="Typically 40–50%."><input type="number" min="30" max="100" value={f.basicPercentOfGross} onChange={num('basicPercentOfGross')} /></Field>
          <Field label="HRA (% of basic)" hint="50% metro / 40% non-metro is common."><input type="number" min="0" max="100" value={f.hraPercentOfBasic} onChange={num('hraPercentOfBasic')} /></Field>
          <Field label="Pay day (of following month)"><input type="number" min="1" max="28" value={f.payDay} onChange={num('payDay')} /></Field>
        </div>
      </Card>
      <Card className="card-pad">
        <SectionLabel index="02">Statutory</SectionLabel>
        <div className="stack" style={{ gap: 10 }}>
          <label className="check-row"><input type="checkbox" checked={f.pfEnabled} onChange={chk('pfEnabled')} /> Provident Fund (12% employee + 12% employer)</label>
          <label className="check-row" style={{ marginLeft: 22 }}><input type="checkbox" checked={f.pfCapAtCeiling} disabled={!f.pfEnabled} onChange={chk('pfCapAtCeiling')} /> Restrict PF wages to the ₹15,000 ceiling</label>
          <label className="check-row"><input type="checkbox" checked={f.esiEnabled} onChange={chk('esiEnabled')} /> ESI (0.75% + 3.25% for gross ≤ ₹21,000)</label>
          <label className="check-row"><input type="checkbox" checked={f.ptEnabled} onChange={chk('ptEnabled')} /> Professional Tax (as per the company’s state)</label>
          <label className="check-row"><input type="checkbox" checked={f.lopForAbsence} onChange={chk('lopForAbsence')} /> Treat unmarked working days as loss of pay</label>
        </div>
        <div className="inline" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
          <Button loading={save.isPending} onClick={() => save.mutate()}>Save settings</Button>
        </div>
      </Card>
    </div>
  );
}
