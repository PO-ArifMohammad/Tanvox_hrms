import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Paperclip, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/auth-context';
import { P } from '../../auth/permissions';
import DataTable from '../../components/DataTable';
import Page from '../../components/Page';
import { StatCard } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Button, ChipFilter, Field, Pagination, Person, Select, Tabs } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { useToast } from '../../components/ui/toast-context';
import { api, download } from '../../lib/api';
import { date, fullName, moneyExact, todayIso } from '../../lib/format';
import { label } from '../../lib/labels';
import { useSave } from '../../lib/use-save';

const receipt = (r) => (r.receiptName
  ? <button className="link-btn" onClick={(e) => { e.stopPropagation(); download(`/expenses/${r.id}/receipt`, r.receiptName); }}><Paperclip size={12} /> {r.receiptName}</button>
  : <span className="muted">—</span>);

export default function ExpensesPage() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'mine';
  return (
    <Page title="Expenses" eyebrow="Claims & reimbursements">
      <Tabs active={tab} onChange={(t) => setParams({ tab: t })} tabs={[
        { key: 'mine', label: 'My claims' },
        can(P.ExpensesApprove) && { key: 'approvals', label: 'Review claims' },
      ]} />
      {tab === 'mine' ? <MyClaims /> : <Review />}
    </Page>
  );
}

function MyClaims() {
  const qc = useQueryClient();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [withdrawing, setWithdrawing] = useState(null);
  const q = useQuery({ queryKey: ['expenses', 'me'], queryFn: () => api.get('/expenses/me') });
  const sum = (rows, s) => rows.filter((r) => s.includes(r.status)).reduce((t, r) => t + r.amount, 0);
  return (
    <>
      <div className="page-toolbar">
        <span className="muted">Approved claims are paid with your next salary.</span>
        <Button onClick={() => setSubmitting(true)}><Plus size={14} /> New claim</Button>
      </div>
      <QueryState query={q}>
        {(rows) => (
          <>
            <div className="stat-grid">
              <StatCard label="Awaiting approval" value={moneyExact(sum(rows, ['PENDING']))} tone="ochre" />
              <StatCard label="Approved, to be paid" value={moneyExact(sum(rows, ['APPROVED']))} />
              <StatCard label="Reimbursed" value={moneyExact(sum(rows, ['REIMBURSED']))} tone="approved" />
            </div>
            <DataTable rows={rows} empty="No claims yet." columns={[
              { key: 'code', label: 'Ref', mono: true },
              { key: 'expenseDate', label: 'Date', render: (r) => date(r.expenseDate), sortable: true },
              { key: 'category', label: 'Category' },
              { key: 'description', label: 'Description' },
              { key: 'amount', label: 'Amount', align: 'right', sortable: true, render: (r) => <strong>{moneyExact(r.amount)}</strong> },
              { key: 'receipt', label: 'Receipt', render: receipt },
              { key: 'status', label: 'Status', render: (r) => <StatusStamp status={r.status} /> },
              { key: 'reviewNote', label: 'Note', render: (r) => r.reviewNote ?? '—' },
              { key: 'act', label: '', align: 'right', render: (r) => r.status === 'PENDING' && <Button variant="ghost" size="sm" onClick={() => setWithdrawing(r)}>Withdraw</Button> },
            ]} />
          </>
        )}
      </QueryState>
      {submitting && <SubmitModal onClose={() => setSubmitting(false)} />}
      {withdrawing && (
        <ConfirmDialog title="Withdraw claim" message={`Withdraw ${withdrawing.code} (${moneyExact(withdrawing.amount)})?`} danger confirmLabel="Withdraw"
          onConfirm={async () => { await api.del(`/expenses/${withdrawing.id}`); qc.invalidateQueries({ queryKey: ['expenses'] }); toast.success('Claim withdrawn'); }}
          onClose={() => setWithdrawing(null)} />
      )}
    </>
  );
}

function SubmitModal({ onClose }) {
  const categories = useQuery({ queryKey: ['expenses', 'categories'], queryFn: () => api.get('/expenses/categories'), staleTime: Infinity });
  const [f, setF] = useState({ category: '', amount: '', expenseDate: todayIso(), description: '' });
  const [file, setFile] = useState(null);
  const [error, setError] = useState(null);
  const save = useSave(() => {
    const form = new FormData();
    Object.entries(f).forEach(([k, v]) => form.append(k, String(v).trim()));
    if (file) form.append('receipt', file);
    return api.upload('/expenses', form);
  }, {
    refresh: [['expenses']],
    message: (r) => `${r.code} submitted`,
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const set = (k) => (e) => setF({ ...f, [k]: e?.target ? e.target.value : e });
  return (
    <Modal title="New expense claim" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={!f.category || !f.amount || f.description.trim().length < 3} onClick={() => save.mutate()}>Submit claim</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Category"><Select value={f.category} onChange={set('category')} placeholder="Select…" options={categories.data ?? []} /></Field>
        <Field label="Amount (₹)"><input type="number" min="1" step="0.01" value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Date of expense"><input type="date" max={todayIso()} value={f.expenseDate} onChange={set('expenseDate')} /></Field>
        <Field label="Receipt" hint="PDF or image, up to 10 MB"><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
        <Field label="Description" full><textarea rows={3} value={f.description} onChange={set('description')} placeholder="Cab to client site — Whitefield" /></Field>
      </div>
    </Modal>
  );
}

function Review() {
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [acting, setActing] = useState(null);
  const q = useQuery({ queryKey: ['expenses', 'all', status, page], queryFn: () => api.get('/expenses', { status, page, pageSize: 25 }), placeholderData: (p) => p });
  const review = async (r, approve, note) => {
    await api.post(`/expenses/${r.id}/review`, { approve, note });
    qc.invalidateQueries({ queryKey: ['expenses'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    toast.success(approve ? 'Claim approved — it will be paid with the next payroll' : 'Claim rejected');
  };
  return (
    <>
      <div className="page-toolbar">
        <ChipFilter value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={['PENDING', 'APPROVED', 'REIMBURSED', 'REJECTED', ''].map((s) => ({ value: s, label: s ? label(s) : 'All' }))} />
      </div>
      <QueryState query={q}>
        {(d) => (
          <>
            <DataTable rows={d.items} empty="No claims in this view." columns={[
              { key: 'code', label: 'Ref', mono: true },
              { key: 'employee', label: 'Employee', render: (r) => <Person name={fullName(r.employee)} sub={r.employee.department?.name} /> },
              { key: 'expenseDate', label: 'Date', render: (r) => date(r.expenseDate) },
              { key: 'category', label: 'Category' },
              { key: 'description', label: 'Description' },
              { key: 'amount', label: 'Amount', align: 'right', render: (r) => <strong>{moneyExact(r.amount)}</strong> },
              { key: 'receipt', label: 'Receipt', render: receipt },
              { key: 'status', label: 'Status', render: (r) => <StatusStamp status={r.status} /> },
              { key: 'act', label: '', align: 'right', render: (r) => r.status === 'PENDING' && (
                <div className="row-actions">
                  <button className="icon-action icon-action--approve" title="Approve" onClick={() => setActing({ r, approve: true })}><Check size={14} /></button>
                  <button className="icon-action icon-action--reject" title="Reject" onClick={() => setActing({ r, approve: false })}><X size={14} /></button>
                </div>
              ) },
            ]} />
            <Pagination page={d.page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </QueryState>
      {acting && (
        <ConfirmDialog
          title={acting.approve ? 'Approve claim' : 'Reject claim'}
          message={`${fullName(acting.r.employee)} — ${acting.r.category}, ${moneyExact(acting.r.amount)}: “${acting.r.description}”`}
          confirmLabel={acting.approve ? 'Approve' : 'Reject'}
          danger={!acting.approve}
          noteLabel={acting.approve ? 'Note (optional)' : 'Reason for rejection'}
          noteRequired={!acting.approve}
          onConfirm={(note) => review(acting.r, acting.approve, note)}
          onClose={() => setActing(null)}
        />
      )}
    </>
  );
}
