import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Page from '../../components/Page';
import { Card, SectionLabel } from '../../components/Primitives';
import { Button, Field, Tabs } from '../../components/ui/Controls';
import { QueryState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { money } from '../../lib/format';
import { useSave } from '../../lib/use-save';
import PayslipView from './PayslipView';
import './Payslip.css';

export default function PayslipPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'slips';
  return (
    <Page title="My payslips" eyebrow="Salary & tax">
      <Tabs active={tab} onChange={(t) => setParams({ tab: t })} tabs={[{ key: 'slips', label: 'Payslips' }, { key: 'tax', label: 'Tax regime & declarations' }]} />
      {tab === 'slips' ? <Slips /> : <TaxSettings />}
    </Page>
  );
}

function Slips() {
  const list = useQuery({ queryKey: ['payroll', 'payslips', 'me'], queryFn: () => api.get('/payroll/payslips/me') });
  const [selected, setSelected] = useState(null);
  const id = selected ?? list.data?.[0]?.id;
  const slip = useQuery({ queryKey: ['payroll', 'payslips', id], queryFn: () => api.get(`/payroll/payslips/${id}`), enabled: !!id });

  return (
    <QueryState query={list} empty={(d) => !d.length} emptyTitle="No payslips yet" emptyBody="Payslips appear here once your company disburses payroll.">
      {(slips) => (
        <div className="dash-grid-2 payslip-layout">
          <QueryState query={slip}>{(s) => <PayslipView slip={s} />}</QueryState>
          <Card style={{ padding: '4px 0', alignSelf: 'start' }}>
            <div style={{ padding: '12px 16px 4px' }}><SectionLabel index="#">Archive</SectionLabel></div>
            {slips.map((s) => (
              <button key={s.id} className={`archive-row ${s.id === id ? 'is-active' : ''}`} onClick={() => setSelected(s.id)}
                style={{ width: '100%', background: s.id === id ? 'var(--ledger-tint)' : 'none', border: 'none', textAlign: 'left' }}>
                <span>{s.label}</span>
                <span className="mono">{money(s.net)}</span>
              </button>
            ))}
          </Card>
        </div>
      )}
    </QueryState>
  );
}

function currentFy() {
  const d = new Date();
  return d.getMonth() + 1 >= 4 ? d.getFullYear() : d.getFullYear() - 1;
}

function TaxSettings() {
  const [fy, setFy] = useState(currentFy());
  const q = useQuery({ queryKey: ['payroll', 'tax', fy], queryFn: () => api.get('/payroll/tax/me', { fiscalYear: fy }) });
  return (
    <>
      <div className="page-toolbar">
        <div className="inline">
          {[currentFy() - 1, currentFy()].map((y) => (
            <button key={y} className={`chip-filter ${fy === y ? 'is-active' : ''}`} onClick={() => setFy(y)}>FY {y}-{String(y + 1).slice(2)}</button>
          ))}
        </div>
      </div>
      <QueryState query={q}>{(t) => <TaxForm key={`${fy}-${t.regime}`} t={t} />}</QueryState>
    </>
  );
}

function TaxForm({ t }) {
  const d = t.declaration ?? {};
  const [regime, setRegime] = useState(t.regime);
  const [f, setF] = useState({
    section80C: d.section80C ?? 0, section80D: d.section80D ?? 0, annualRentPaid: d.annualRentPaid ?? 0,
    metroCity: d.metroCity ?? false, homeLoanInterest: d.homeLoanInterest ?? 0, otherDeductions: d.otherDeductions ?? 0,
  });
  const save = useSave(() => api.put('/payroll/tax/me', { fiscalYear: t.fiscalYear, regime, ...(regime === 'OLD' ? { declaration: f } : {}) }), {
    refresh: [['payroll', 'tax']],
    message: 'Tax preferences saved — applied from the next payroll run',
  });
  const num = (k) => (e) => setF({ ...f, [k]: Math.max(0, Math.round(Number(e.target.value) || 0)) });

  return (
    <div className="dash-grid-2">
      <Card className="card-pad">
        <SectionLabel index="01">Tax regime for FY {t.fiscalYear}-{String(t.fiscalYear + 1).slice(2)}</SectionLabel>
        <div className="stack" style={{ gap: 10 }}>
          <label className="check-row"><input type="radio" name="regime" checked={regime === 'NEW'} onChange={() => setRegime('NEW')} />
            <span><strong>New regime</strong> (default) — lower slab rates, ₹75,000 standard deduction, no tax up to ₹12 lakh taxable income. Most exemptions not available.</span></label>
          <label className="check-row"><input type="radio" name="regime" checked={regime === 'OLD'} onChange={() => setRegime('OLD')} />
            <span><strong>Old regime</strong> — higher slabs, ₹50,000 standard deduction, but allows HRA exemption, 80C, 80D and home-loan interest.</span></label>
        </div>
        <p className="muted">Salaried employees choose once per financial year; your HR team may lock changes after the first payroll of the year.</p>
      </Card>
      <Card className="card-pad">
        <SectionLabel index="02">Investment declarations</SectionLabel>
        {regime === 'NEW' ? (
          <p className="muted" style={{ margin: 0 }}>Declarations only reduce TDS under the old regime. Employer PF is already accounted for.</p>
        ) : (
          <div className="form-grid">
            <Field label="80C investments (₹/yr)" hint="PPF, ELSS, LIC, tuition… Your PF counts too; cap ₹1.5L."><input type="number" min="0" value={f.section80C} onChange={num('section80C')} /></Field>
            <Field label="80D health insurance (₹/yr)"><input type="number" min="0" value={f.section80D} onChange={num('section80D')} /></Field>
            <Field label="Rent paid (₹/yr)" hint="For HRA exemption."><input type="number" min="0" value={f.annualRentPaid} onChange={num('annualRentPaid')} /></Field>
            <Field label="Home-loan interest (₹/yr)" hint="Self-occupied, cap ₹2L."><input type="number" min="0" value={f.homeLoanInterest} onChange={num('homeLoanInterest')} /></Field>
            <Field label="Other deductions (₹/yr)" hint="80E, 80G, 80TTA…"><input type="number" min="0" value={f.otherDeductions} onChange={num('otherDeductions')} /></Field>
            <Field label=" "><label className="check-row"><input type="checkbox" checked={f.metroCity} onChange={(e) => setF({ ...f, metroCity: e.target.checked })} /> I live in a metro city (50% HRA rule)</label></Field>
          </div>
        )}
        <div className="inline" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
          <Button loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
        </div>
      </Card>
    </div>
  );
}
