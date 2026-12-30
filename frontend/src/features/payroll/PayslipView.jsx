import { FileDown } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { Card, SectionLabel } from '../../components/Primitives';
import StatusStamp from '../../components/StatusStamp';
import { Button } from '../../components/ui/Controls';
import { useToast } from '../../components/ui/toast-context';
import { openFile } from '../../lib/api';
import { date, fullName, money } from '../../lib/format';
import { label } from '../../lib/labels';
import './Payslip.css';

const Line = ({ label: l, value, bold, hideZero }) => (hideZero && !value ? null : (
  <div className={`payslip-line ${bold ? 'payslip-line--bold' : ''}`}><span>{l}</span><span>{money(value)}</span></div>
));

export default function PayslipView({ slip }) {
  const { company } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [showTax, setShowTax] = useState(false);
  const e = slip.employee;
  const t = slip.taxComputation;

  const pdf = async () => {
    setBusy(true);
    try {
      await openFile(`/payroll/payslips/${slip.id}/pdf`);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="payslip">
      <div className="payslip__head">
        <div>
          <span className="payslip__company">{company?.name}</span>
          <span className="payslip__period">Payslip for {slip.label} · {slip.code}</span>
        </div>
        <div className="inline">
          {slip.run && <StatusStamp status={slip.run.status} />}
          <Button variant="ghost" loading={busy} onClick={pdf}><FileDown size={14} /> PDF</Button>
        </div>
      </div>

      {e && (
        <dl className="kv-grid payslip__employee-info">
          <div><dt>Employee</dt><dd>{fullName(e)} ({e.code})</dd></div>
          <div><dt>Designation</dt><dd>{e.designation?.name} · {e.department?.name}</dd></div>
          <div><dt>PAN / UAN</dt><dd className="mono">{e.pan ?? '—'} / {e.uan ?? '—'}</dd></div>
          <div><dt>Date of joining</dt><dd>{date(e.joinedOn)}</dd></div>
          <div><dt>Paid days</dt><dd>{slip.paidDays} of {slip.daysInMonth}{slip.lopDays ? ` (LOP ${slip.lopDays})` : ''}</dd></div>
          <div><dt>Tax regime</dt><dd>{label(slip.taxRegime)}</dd></div>
        </dl>
      )}

      <div className="payslip__columns">
        <div>
          <SectionLabel index="A">Earnings</SectionLabel>
          <Line label="Basic" value={slip.basic} />
          <Line label="House Rent Allowance" value={slip.hra} />
          <Line label="Conveyance" value={slip.conveyance} hideZero />
          <Line label="Other allowance" value={slip.otherAllowance} hideZero />
          <Line label="Special allowance" value={slip.specialAllowance} />
          <Line label="Bonus" value={slip.bonus} hideZero />
          <Line label="Gross earnings" value={slip.gross} bold />
        </div>
        <div>
          <SectionLabel index="B">Deductions</SectionLabel>
          <Line label="Provident Fund (employee)" value={slip.pfEmployee} />
          <Line label="ESI (employee)" value={slip.esiEmployee} hideZero />
          <Line label="Professional Tax" value={slip.professionalTax} />
          <Line label="Income Tax (TDS)" value={slip.tds} />
          <Line label="Other deductions" value={slip.otherDeductions} hideZero />
          <Line label="Total deductions" value={slip.totalDeductions} bold />
          {slip.reimbursements > 0 && <><div style={{ height: 10 }} /><Line label="Expense reimbursements (+)" value={slip.reimbursements} /></>}
        </div>
      </div>

      <div className="payslip__net">
        <span>Net pay</span>
        <span>{money(slip.net)}</span>
      </div>
      <p className="muted">Employer contributions (not deducted from you): PF {money(slip.pfEmployer)}{slip.esiEmployer ? ` · ESI ${money(slip.esiEmployer)}` : ''}.</p>

      {t && (
        <>
          <button className="link-btn" onClick={() => setShowTax((s) => !s)}>{showTax ? 'Hide' : 'Show'} income-tax working</button>
          {showTax && (
            <table className="tax-table" style={{ marginTop: 10 }}>
              <tbody>
                <tr><td>Projected annual gross (FY)</td><td>{money(t.projectedAnnualGross)}</td></tr>
                {t.exemptions?.hra > 0 && <tr><td>Less: HRA exemption</td><td>− {money(t.exemptions.hra)}</td></tr>}
                {Object.entries(t.deductions ?? {}).filter(([, v]) => v > 0).map(([k, v]) => (
                  <tr key={k}><td>Less: {DEDUCTION_LABELS[k] ?? k}</td><td>− {money(v)}</td></tr>
                ))}
                <tr className="total"><td>Taxable income</td><td>{money(t.taxableIncome)}</td></tr>
                <tr><td>Tax on income</td><td>{money(t.taxOnIncome)}</td></tr>
                {t.rebate87A > 0 && <tr><td>Less: rebate u/s 87A</td><td>− {money(t.rebate87A)}</td></tr>}
                {t.surcharge > 0 && <tr><td>Surcharge</td><td>{money(t.surcharge)}</td></tr>}
                <tr><td>Health &amp; education cess (4%)</td><td>{money(t.cess)}</td></tr>
                <tr className="total"><td>Annual tax liability</td><td>{money(t.totalTax)}</td></tr>
                <tr><td>TDS deducted earlier this FY</td><td>{money(t.tdsPaidSoFar)}</td></tr>
                <tr><td>Spread over remaining months (incl. this)</td><td>{t.monthsLeftIncludingThis}</td></tr>
                <tr className="total"><td>TDS this month</td><td>{money(slip.tds)}</td></tr>
              </tbody>
            </table>
          )}
        </>
      )}
    </Card>
  );
}

const DEDUCTION_LABELS = {
  standard: 'Standard deduction', professionalTax: 'Professional tax', section80C: 'Section 80C (incl. PF)', section80D: 'Section 80D',
  homeLoanInterest: 'Home-loan interest (24b)', other: 'Other deductions',
};
