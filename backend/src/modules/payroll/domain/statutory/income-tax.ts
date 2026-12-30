/**
 * Indian income tax for salaried individuals (resident, below 60).
 *
 * Rates follow the Finance Act 2025 (FY 2025-26), which the Income-tax Act, 2025 carries
 * into FY 2026-27. Each Union Budget can change these numbers — add a new entry to
 * TAX_RULES keyed by fiscal-year start and the engine picks it up automatically.
 */

export type Regime = 'OLD' | 'NEW';

interface Slab { upTo: number; rate: number }
interface SurchargeBand { above: number; rate: number }

export interface RegimeRules {
  standardDeduction: number;
  slabs: Slab[];
  /** Section 87A: tax is nil when taxable income ≤ limit (rebate capped at maxRebate) */
  rebateLimit: number;
  maxRebate: number;
  /** New regime grants marginal relief just above the rebate limit */
  rebateMarginalRelief: boolean;
  surcharge: SurchargeBand[];
}

export interface FiscalYearRules {
  NEW: RegimeRules;
  OLD: RegimeRules;
  cessRate: number;
  limits: { section80C: number; section80D: number; homeLoanInterest: number; professionalTax: number };
}

const FY2025: FiscalYearRules = {
  NEW: {
    standardDeduction: 75_000,
    slabs: [
      { upTo: 400_000, rate: 0 }, { upTo: 800_000, rate: 0.05 }, { upTo: 1_200_000, rate: 0.1 },
      { upTo: 1_600_000, rate: 0.15 }, { upTo: 2_000_000, rate: 0.2 }, { upTo: 2_400_000, rate: 0.25 }, { upTo: Infinity, rate: 0.3 },
    ],
    rebateLimit: 1_200_000,
    maxRebate: 60_000,
    rebateMarginalRelief: true,
    surcharge: [{ above: 5_000_000, rate: 0.1 }, { above: 10_000_000, rate: 0.15 }, { above: 20_000_000, rate: 0.25 }],
  },
  OLD: {
    standardDeduction: 50_000,
    slabs: [{ upTo: 250_000, rate: 0 }, { upTo: 500_000, rate: 0.05 }, { upTo: 1_000_000, rate: 0.2 }, { upTo: Infinity, rate: 0.3 }],
    rebateLimit: 500_000,
    maxRebate: 12_500,
    rebateMarginalRelief: false,
    surcharge: [{ above: 5_000_000, rate: 0.1 }, { above: 10_000_000, rate: 0.15 }, { above: 20_000_000, rate: 0.25 }, { above: 50_000_000, rate: 0.37 }],
  },
  cessRate: 0.04,
  limits: { section80C: 150_000, section80D: 100_000, homeLoanInterest: 200_000, professionalTax: 2_500 },
};

export const TAX_RULES: Record<number, FiscalYearRules> = {
  2025: FY2025,
  2026: FY2025,
};

export function rulesFor(fiscalYear: number): FiscalYearRules {
  const years = Object.keys(TAX_RULES).map(Number).sort((a, b) => a - b);
  const applicable = years.filter((y) => y <= fiscalYear).pop() ?? years[0];
  return TAX_RULES[applicable];
}

function slabTax(income: number, slabs: Slab[]): number {
  let tax = 0;
  let lower = 0;
  for (const s of slabs) {
    if (income <= lower) break;
    tax += (Math.min(income, s.upTo) - lower) * s.rate;
    lower = s.upTo;
  }
  return tax;
}

export interface TaxDeclarations {
  section80C: number;
  section80D: number;
  annualRentPaid: number;
  metroCity: boolean;
  homeLoanInterest: number;
  otherDeductions: number;
}

export interface AnnualTaxInput {
  regime: Regime;
  fiscalYear: number;
  annualGross: number;
  annualBasic: number;
  annualHra: number;
  annualEmployeePf: number;
  annualProfessionalTax: number;
  declarations?: TaxDeclarations;
}

export interface AnnualTaxResult {
  regime: Regime;
  grossIncome: number;
  exemptions: { hra: number };
  deductions: { standard: number; professionalTax: number; section80C: number; section80D: number; homeLoanInterest: number; other: number };
  taxableIncome: number;
  taxOnIncome: number;
  rebate87A: number;
  surcharge: number;
  cess: number;
  totalTax: number;
}

/** Annual tax liability for one employee under the chosen regime. */
export function annualTax(input: AnnualTaxInput): AnnualTaxResult {
  const fy = rulesFor(input.fiscalYear);
  const r = fy[input.regime];
  const d = input.declarations;

  let hraExemption = 0;
  const deductions = { standard: r.standardDeduction, professionalTax: 0, section80C: 0, section80D: 0, homeLoanInterest: 0, other: 0 };

  if (input.regime === 'OLD') {
    if (d && d.annualRentPaid > 0) {
      hraExemption = Math.max(0, Math.min(
        input.annualHra,
        d.annualRentPaid - 0.1 * input.annualBasic,
        (d.metroCity ? 0.5 : 0.4) * input.annualBasic,
      ));
    }
    deductions.professionalTax = Math.min(input.annualProfessionalTax, fy.limits.professionalTax);
    deductions.section80C = Math.min(fy.limits.section80C, input.annualEmployeePf + (d?.section80C ?? 0));
    deductions.section80D = Math.min(fy.limits.section80D, d?.section80D ?? 0);
    deductions.homeLoanInterest = Math.min(fy.limits.homeLoanInterest, d?.homeLoanInterest ?? 0);
    deductions.other = Math.max(0, d?.otherDeductions ?? 0);
  }

  const totalDeductions = Object.values(deductions).reduce((a, b) => a + b, 0);
  const taxableIncome = Math.max(0, Math.round(input.annualGross - hraExemption - totalDeductions));

  const taxOnIncome = slabTax(taxableIncome, r.slabs);
  let rebate = 0;
  if (taxableIncome <= r.rebateLimit) {
    rebate = Math.min(taxOnIncome, r.maxRebate);
  } else if (r.rebateMarginalRelief) {
    // Tax payable may not exceed the income earned above the rebate limit.
    const excess = taxableIncome - r.rebateLimit;
    if (taxOnIncome > excess) rebate = taxOnIncome - excess;
  }
  const afterRebate = Math.max(0, taxOnIncome - rebate);
  const band = [...r.surcharge].reverse().find((b) => taxableIncome > b.above);
  const surcharge = band ? afterRebate * band.rate : 0;
  const cess = (afterRebate + surcharge) * fy.cessRate;

  return {
    regime: input.regime,
    grossIncome: Math.round(input.annualGross),
    exemptions: { hra: Math.round(hraExemption) },
    deductions: Object.fromEntries(Object.entries(deductions).map(([k, v]) => [k, Math.round(v)])) as AnnualTaxResult['deductions'],
    taxableIncome,
    taxOnIncome: Math.round(taxOnIncome),
    rebate87A: Math.round(rebate),
    surcharge: Math.round(surcharge),
    cess: Math.round(cess),
    totalTax: Math.round(afterRebate + surcharge + cess),
  };
}
