import { annualTax, type AnnualTaxResult, type Regime, type TaxDeclarations } from './statutory/income-tax';
import { professionalTax } from './statutory/professional-tax';
import { esi, providentFund } from './statutory/social-security';

export interface SalaryComponents {
  monthlyGross: number;
  basic: number;
  hra: number;
  specialAllowance: number;
  conveyance: number;
  otherAllowance: number;
}

export interface PayslipInput {
  salary: SalaryComponents;
  year: number;
  month: number;
  fiscalYear: number;
  daysInMonth: number;
  lopDays: number;
  /** Months left in the fiscal year AFTER this one (March → 0) */
  remainingMonths: number;
  regime: Regime;
  declarations?: TaxDeclarations;
  config: { pfEnabled: boolean; pfCapAtCeiling: boolean; esiEnabled: boolean; ptEnabled: boolean; state: string };
  gender?: string | null;
  /** Figures already paid earlier in this fiscal year */
  ytd: { gross: number; basic: number; hra: number; pfEmployee: number; professionalTax: number; tds: number };
  bonus?: number;
  reimbursements?: number;
}

export interface PayslipResult {
  paidDays: number;
  lopDays: number;
  basic: number;
  hra: number;
  specialAllowance: number;
  conveyance: number;
  otherAllowance: number;
  bonus: number;
  gross: number;
  pfEmployee: number;
  esiEmployee: number;
  professionalTax: number;
  tds: number;
  totalDeductions: number;
  reimbursements: number;
  net: number;
  pfEmployer: number;
  esiEmployer: number;
  pfWages: number;
  taxComputation: AnnualTaxResult & { projectedAnnualGross: number; tdsPaidSoFar: number; monthsLeftIncludingThis: number };
}

const prorate = (amount: number, factor: number) => Math.round(amount * factor);

/**
 * Computes one month's payslip.
 *
 * - Earnings are pro-rated by paid days (calendar-day basis: paid = days in month − LOP).
 * - PF on earned basic, ESI on earned gross, PT by state slab.
 * - TDS uses the standard "projected annual tax, spread over the remaining months" method:
 *   income already paid this FY + this month + this month's full salary for each remaining
 *   month, minus TDS already deducted, divided by the months left (including this one).
 */
export function computePayslip(input: PayslipInput): PayslipResult {
  const s = input.salary;
  const lopDays = Math.min(Math.max(0, input.lopDays), input.daysInMonth);
  const paidDays = input.daysInMonth - lopDays;
  const factor = input.daysInMonth ? paidDays / input.daysInMonth : 0;

  const basic = prorate(s.basic, factor);
  const hra = prorate(s.hra, factor);
  const conveyance = prorate(s.conveyance, factor);
  const otherAllowance = prorate(s.otherAllowance, factor);
  const bonus = Math.max(0, Math.round(input.bonus ?? 0));
  // Special allowance absorbs rounding so earned components always add up to the pro-rated gross.
  const earnedFixed = prorate(s.monthlyGross, factor);
  const specialAllowance = Math.max(0, earnedFixed - basic - hra - conveyance - otherAllowance);
  const gross = basic + hra + specialAllowance + conveyance + otherAllowance + bonus;

  const pf = input.config.pfEnabled ? providentFund(basic, input.config.pfCapAtCeiling) : { pfWages: 0, employee: 0, employerTotal: 0 };
  const esiResult = input.config.esiEnabled ? esi(s.monthlyGross, gross) : { employee: 0, employer: 0 };
  const pt = input.config.ptEnabled ? professionalTax(input.config.state, gross, input.month, input.gender) : 0;

  // ── TDS projection ──
  const remaining = Math.max(0, input.remainingMonths);
  const fullPf = input.config.pfEnabled ? providentFund(s.basic, input.config.pfCapAtCeiling).employee : 0;
  const fullPt = input.config.ptEnabled ? professionalTax(input.config.state, s.monthlyGross, 1, input.gender) : 0;
  const projectedAnnualGross = input.ytd.gross + gross + s.monthlyGross * remaining;
  const tax = annualTax({
    regime: input.regime,
    fiscalYear: input.fiscalYear,
    annualGross: projectedAnnualGross,
    annualBasic: input.ytd.basic + basic + s.basic * remaining,
    annualHra: input.ytd.hra + hra + s.hra * remaining,
    annualEmployeePf: input.ytd.pfEmployee + pf.employee + fullPf * remaining,
    annualProfessionalTax: input.ytd.professionalTax + pt + fullPt * remaining,
    declarations: input.declarations,
  });
  const monthsLeftIncludingThis = remaining + 1;
  const tds = Math.max(0, Math.round((tax.totalTax - input.ytd.tds) / monthsLeftIncludingThis));

  const totalDeductions = pf.employee + esiResult.employee + pt + tds;
  const reimbursements = Math.max(0, Math.round(input.reimbursements ?? 0));
  const net = gross - totalDeductions + reimbursements;

  return {
    paidDays, lopDays, basic, hra, specialAllowance, conveyance, otherAllowance, bonus, gross,
    pfEmployee: pf.employee, esiEmployee: esiResult.employee, professionalTax: pt, tds,
    totalDeductions, reimbursements, net,
    pfEmployer: pf.employerTotal, esiEmployer: esiResult.employer, pfWages: pf.pfWages,
    taxComputation: { ...tax, projectedAnnualGross: Math.round(projectedAnnualGross), tdsPaidSoFar: input.ytd.tds, monthsLeftIncludingThis },
  };
}

/** Default split of a monthly gross into components, driven by the company's payroll config. */
export function splitGross(monthlyGross: number, basicPercentOfGross: number, hraPercentOfBasic: number): SalaryComponents {
  const basic = Math.round((monthlyGross * basicPercentOfGross) / 100);
  const hra = Math.round((basic * hraPercentOfBasic) / 100);
  return { monthlyGross, basic, hra, specialAllowance: monthlyGross - basic - hra, conveyance: 0, otherAllowance: 0 };
}

/** Months remaining in the Indian fiscal year after the given month (April=11 … March=0). */
export function monthsRemainingInFy(month: number): number {
  return month >= 4 ? 15 - month : 3 - month;
}
