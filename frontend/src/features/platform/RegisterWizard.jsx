import { useState } from 'react';
import { Button, Field, Select } from '../../components/ui/Controls';
import Modal from '../../components/ui/Modal';
import { api } from '../../lib/api';
import { money } from '../../lib/format';
import { INDIAN_STATES, label } from '../../lib/labels';
import { stepClass } from '../../lib/tone';
import { useSave } from '../../lib/use-save';
import { usePlans } from './use-plans';

const STATES = INDIAN_STATES.map(([value, name]) => ({ value, label: name }));

const STEPS = ['Company', 'Compliance', 'Plan', 'CEO'];

export default function RegisterWizard({ onClose, onDone }) {
  const plans = usePlans();
  const [step, setStep] = useState(0);
  const [error, setError] = useState(null);
  const [company, setCompany] = useState({ name: '', legalName: '', email: '', phone: '', address: '', state: 'KA', gstin: '', pan: '', tan: '' });
  const [plan, setPlan] = useState({ planId: '', activation: 'TRIAL', trialDays: 14 });
  const [admin, setAdmin] = useState({ firstName: '', lastName: '', email: '', mobile: '' });
  const save = useSave(() => {
    const clean = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]).filter(([, v]) => v !== ''));
    return api.post('/platform/companies', {
      company: clean(company), planId: plan.planId, activation: plan.activation,
      ...(plan.activation === 'TRIAL' ? { trialDays: Number(plan.trialDays) } : {}), admin: clean(admin),
    });
  }, {
    refresh: [['platform']],
    onDone: (res) => onDone(res),
    onError: (e) => setError(e.message),
  });
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const valid = [
    company.name.trim().length >= 2 && email.test(company.email) && company.state,
    (!company.gstin || /^\d{2}[A-Z]{5}\d{4}[A-Z]\dZ[A-Z\d]$/.test(company.gstin)) && (!company.pan || /^[A-Z]{5}\d{4}[A-Z]$/.test(company.pan)) && (!company.tan || /^[A-Z]{4}\d{5}[A-Z]$/.test(company.tan)),
    !!plan.planId && (plan.activation === 'ACTIVE' || (plan.trialDays >= 1 && plan.trialDays <= 90)),
    admin.firstName.trim() && admin.lastName.trim() && email.test(admin.email) && /^\+?[\d\s-]{8,20}$/.test(admin.mobile.trim()),
  ];
  const setC = (k, upper) => (e) => setCompany({ ...company, [k]: upper ? e.target.value.toUpperCase() : e.target.value });
  const setA = (k) => (e) => setAdmin({ ...admin, [k]: e.target.value });
  const selected = plans.data?.find((p) => p.id === plan.planId);

  return (
    <Modal title="Register a company" size="wide" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={step ? () => setStep(step - 1) : onClose}>{step ? 'Back' : 'Cancel'}</Button>
      {step < STEPS.length - 1
        ? <Button disabled={!valid[step]} onClick={() => setStep(step + 1)}>Next</Button>
        : <Button loading={save.isPending} disabled={!valid.every(Boolean)} onClick={() => save.mutate()}>Create company</Button>}
    </>}>
      <ol className="wizard-steps">
        {STEPS.map((s, i) => <li key={s} className={stepClass(i, step)}><span>{i + 1}</span> {s}</li>)}
      </ol>
      {error && <div className="form-error">{error}</div>}
      {step === 0 && (
        <div className="form-grid">
          <Field label="Company name *"><input value={company.name} onChange={setC('name')} /></Field>
          <Field label="Legal name"><input value={company.legalName} onChange={setC('legalName')} placeholder="… Pvt. Ltd." /></Field>
          <Field label="Company email *"><input type="email" value={company.email} onChange={setC('email')} /></Field>
          <Field label="Phone"><input value={company.phone} onChange={setC('phone')} /></Field>
          <Field label="State *" hint="Used for Professional Tax."><Select value={company.state} onChange={(v) => setCompany({ ...company, state: v })} options={STATES} /></Field>
          <Field label="Address" full><textarea rows={2} value={company.address} onChange={setC('address')} /></Field>
        </div>
      )}
      {step === 1 && (
        <div className="form-grid">
          <Field label="GSTIN" hint="Optional — 15 characters"><input className="mono" value={company.gstin} onChange={setC('gstin', true)} maxLength={15} /></Field>
          <Field label="PAN" hint="Optional"><input className="mono" value={company.pan} onChange={setC('pan', true)} maxLength={10} /></Field>
          <Field label="TAN" hint="Optional — needed for TDS"><input className="mono" value={company.tan} onChange={setC('tan', true)} maxLength={10} /></Field>
          <p className="muted" style={{ gridColumn: '1 / -1' }}>These can be completed later by the company’s HR from Settings.</p>
        </div>
      )}
      {step === 2 && (
        <>
          <div className="plan-pick">
            {(plans.data ?? []).filter((p) => p.isActive).map((p) => (
              <button key={p.id} type="button" className={`plan-pick__card ${plan.planId === p.id ? 'is-active' : ''}`} onClick={() => setPlan({ ...plan, planId: p.id })}>
                <strong>{p.name}</strong>
                <span className="plan-pick__price">{money(p.monthlyPrice)}<small>/mo</small></span>
                <span className="muted">Up to {p.maxEmployees} employees · {p.modules.length} modules</span>
              </button>
            ))}
          </div>
          <div className="form-grid" style={{ marginTop: 16 }}>
            <Field label="Activation">
              <Select value={plan.activation} onChange={(v) => setPlan({ ...plan, activation: v })} options={[{ value: 'TRIAL', label: 'Start a free trial' }, { value: 'ACTIVE', label: 'Activate immediately (paid)' }]} />
            </Field>
            {plan.activation === 'TRIAL' && <Field label="Trial length (days)"><input type="number" min="1" max="90" value={plan.trialDays} onChange={(e) => setPlan({ ...plan, trialDays: Number(e.target.value) })} /></Field>}
          </div>
          {selected && <p className="muted">Modules: {selected.modules.map(label).join(', ')}</p>}
        </>
      )}
      {step === 3 && (
        <>
          <p className="muted" style={{ marginTop: 0 }}>This person becomes the company’s CEO and receives a temporary password. The CEO creates the CFO, COO, CTO and CIO logins; the COO creates HR Managers; HR creates everyone else. Departments, designations, leave types and payroll defaults are created automatically.</p>
          <div className="form-grid">
            <Field label="First name *"><input value={admin.firstName} onChange={setA('firstName')} /></Field>
            <Field label="Last name *"><input value={admin.lastName} onChange={setA('lastName')} /></Field>
            <Field label="Work email *"><input type="email" value={admin.email} onChange={setA('email')} /></Field>
            <Field label="Mobile *" hint="e.g. +91 98450 12345"><input value={admin.mobile} onChange={setA('mobile')} maxLength={20} /></Field>
          </div>
        </>
      )}
    </Modal>
  );
}
