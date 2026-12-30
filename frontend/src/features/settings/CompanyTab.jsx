import { useState } from 'react';
import { Card, SectionLabel } from '../../components/Primitives';
import { Button, Field, Select } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { INDIAN_STATES } from '../../lib/labels';
import { useCompany, useSaveCompany } from './use-company';

export default function CompanyTab() {
  const q = useCompany();
  return <QueryState query={q}>{(c) => <CompanyForm c={c} />}</QueryState>;
}

function CompanyForm({ c }) {
  const save = useSaveCompany('Company details saved');
  const [f, setF] = useState({
    name: c.name ?? '', legalName: c.legalName ?? '', email: c.email ?? '', phone: c.phone ?? '', address: c.address ?? '', state: c.state ?? '',
    gstin: c.gstin ?? '', pan: c.pan ?? '', tan: c.tan ?? '', pfRegNo: c.pfRegNo ?? '', esiRegNo: c.esiRegNo ?? '',
  });
  const set = (k, upper) => (e) => setF({ ...f, [k]: upper ? e.target.value.toUpperCase() : e.target.value });
  return (
    <div className="dash-grid-2">
      <Card className="card-pad">
        <SectionLabel index="01">Organisation</SectionLabel>
        <div className="form-grid">
          <Field label="Display name"><input value={f.name} onChange={set('name')} /></Field>
          <Field label="Legal name"><input value={f.legalName} onChange={set('legalName')} /></Field>
          <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Phone"><input value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Registered address" full><textarea rows={2} value={f.address} onChange={set('address')} /></Field>
          <Field label="State" hint="Determines Professional Tax slabs."><Select value={f.state} onChange={(v) => setF({ ...f, state: v })} options={INDIAN_STATES.map(([value, name]) => ({ value, label: name }))} /></Field>
          <Field label="Company code"><input value={c.code} disabled /></Field>
        </div>
      </Card>
      <Card className="card-pad">
        <SectionLabel index="02">Statutory registrations</SectionLabel>
        <div className="form-grid">
          <Field label="GSTIN"><input className="mono" value={f.gstin} onChange={set('gstin', true)} maxLength={15} /></Field>
          <Field label="PAN"><input className="mono" value={f.pan} onChange={set('pan', true)} maxLength={10} /></Field>
          <Field label="TAN" hint="Needed for TDS returns (24Q)."><input className="mono" value={f.tan} onChange={set('tan', true)} maxLength={10} /></Field>
          <Field label="PF establishment code"><input className="mono" value={f.pfRegNo} onChange={set('pfRegNo', true)} /></Field>
          <Field label="ESI code"><input className="mono" value={f.esiRegNo} onChange={set('esiRegNo')} /></Field>
        </div>
        {c.noSubscription
          ? <p className="muted">No subscription needed: every module, with no employee limit.</p>
          : <p className="muted">Plan: <strong>{c.plan.name}</strong> · up to {c.plan.maxEmployees} employees. Contact the platform admin to change plans.</p>}
        <div className="inline" style={{ justifyContent: 'flex-end' }}>
          <Button loading={save.isPending} onClick={() => save.mutate(f)}>Save details</Button>
        </div>
      </Card>
    </div>
  );
}
