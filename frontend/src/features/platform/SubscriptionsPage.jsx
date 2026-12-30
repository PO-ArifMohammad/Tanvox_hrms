import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import Page from '../../components/Page';
import { Card, SectionLabel } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Button, Field } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { money } from '../../lib/format';
import { label } from '../../lib/labels';
import { useSave } from '../../lib/use-save';

export default function SubscriptionsPage() {
  const [editing, setEditing] = useState(null);
  const q = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api.get('/platform/plans') });
  return (
    <Page title="Subscription plans" eyebrow="Pricing & entitlements" actions={<Button onClick={() => setEditing({})}><Plus size={14} /> New plan</Button>}>
      <QueryState query={q} empty={(d) => !d.length} emptyTitle="No plans" emptyBody="Create a plan to start onboarding companies.">
        {(plans) => (
          <div className="plan-pick" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            {plans.map((p) => (
              <Card key={p.id} className="card-pad" style={p.isActive ? undefined : { opacity: 0.6 }}>
                <div className="inline" style={{ justifyContent: 'space-between' }}>
                  <SectionLabel index={p.code}>{p.name}</SectionLabel>
                  <button className="icon-action" title="Edit" onClick={() => setEditing(p)}><Pencil size={13} /></button>
                </div>
                <div className="plan-pick__price" style={{ fontSize: 26 }}>{money(p.monthlyPrice)}<small>/month</small></div>
                <p className="muted">Up to <strong>{p.maxEmployees}</strong> employees · {p._count?.companies ?? 0} companies subscribed</p>
                <div className="inline" style={{ flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
                  {p.modules.map((m) => <StatusStamp key={m} tone="approved">{label(m)}</StatusStamp>)}
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                {!p.isActive && <p className="muted">Retired — not offered to new companies.</p>}
              </Card>
            ))}
          </div>
        )}
      </QueryState>
      {editing && <PlanModal plan={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function PlanModal({ plan, onClose }) {
  const modules = useQuery({ queryKey: ['platform', 'modules'], queryFn: () => api.get('/platform/plans/modules'), staleTime: Infinity });
  const [f, setF] = useState({
    code: plan?.code ?? '', name: plan?.name ?? '', monthlyPrice: plan?.monthlyPrice ?? 0, maxEmployees: plan?.maxEmployees ?? 25,
    modules: plan?.modules ?? ['attendance', 'leave'], features: (plan?.features ?? []).join('\n'), isActive: plan?.isActive ?? true,
  });
  const [error, setError] = useState(null);
  const save = useSave(() => {
    const body = {
      name: f.name.trim(), monthlyPrice: Number(f.monthlyPrice), maxEmployees: Number(f.maxEmployees), modules: f.modules,
      features: f.features.split('\n').map((s) => s.trim()).filter(Boolean),
    };
    return plan ? api.patch(`/platform/plans/${plan.id}`, { ...body, isActive: f.isActive }) : api.post('/platform/plans', { ...body, code: f.code.trim().toUpperCase() });
  }, {
    refresh: [['platform']],
    message: plan ? 'Plan updated — subscribed companies get the change immediately' : 'Plan created',
    onDone: onClose,
    onError: (e) => setError(e.message),
  });
  const toggle = (m) => setF({ ...f, modules: f.modules.includes(m) ? f.modules.filter((x) => x !== m) : [...f.modules, m] });
  return (
    <Modal title={plan ? `Edit ${plan.name}` : 'New plan'} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={save.isPending} disabled={f.name.trim().length < 2 || (!plan && !/^[A-Za-z][A-Za-z0-9_]{1,19}$/.test(f.code.trim()))} onClick={() => save.mutate()}>Save</Button>
    </>}>
      {error && <div className="form-error">{error}</div>}
      <div className="form-grid">
        <Field label="Code" hint="Fixed once created"><input className="mono" value={f.code} disabled={!!plan} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} maxLength={20} /></Field>
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={40} /></Field>
        <Field label="Monthly price (₹)"><input type="number" min="0" value={f.monthlyPrice} onChange={(e) => setF({ ...f, monthlyPrice: e.target.value })} /></Field>
        <Field label="Employee limit"><input type="number" min="1" value={f.maxEmployees} onChange={(e) => setF({ ...f, maxEmployees: e.target.value })} /></Field>
        <Field label="Modules" full hint="Core people, directory and profile features are always included.">
          <div className="inline" style={{ flexWrap: 'wrap' }}>
            {(modules.data ?? []).map((m) => <button key={m} type="button" className={`chip-filter ${f.modules.includes(m) ? 'is-active' : ''}`} onClick={() => toggle(m)}>{label(m)}</button>)}
          </div>
        </Field>
        <Field label="Feature bullets" full hint="One per line — shown to customers."><textarea rows={4} value={f.features} onChange={(e) => setF({ ...f, features: e.target.value })} /></Field>
        {plan && <Field full><label className="check-row"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Offered to new companies</label></Field>}
      </div>
    </Modal>
  );
}
