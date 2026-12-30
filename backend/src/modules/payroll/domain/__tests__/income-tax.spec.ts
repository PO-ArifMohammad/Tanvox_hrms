import { annualTax, type AnnualTaxInput } from '../statutory/income-tax';

const base = (over: Partial<AnnualTaxInput>): AnnualTaxInput => ({
  regime: 'NEW', fiscalYear: 2025, annualGross: 0, annualBasic: 0, annualHra: 0, annualEmployeePf: 0, annualProfessionalTax: 0, ...over,
});

describe('income tax — new regime (FY 2025-26)', () => {
  it('is nil up to ₹12L taxable thanks to the 87A rebate', () => {
    const r = annualTax(base({ annualGross: 1_275_000 }));
    expect(r.taxableIncome).toBe(1_200_000);
    expect(r.taxOnIncome).toBe(60_000);
    expect(r.rebate87A).toBe(60_000);
    expect(r.totalTax).toBe(0);
  });

  it('applies marginal relief just above ₹12L', () => {
    const r = annualTax(base({ annualGross: 1_285_000 })); // taxable 12.10L
    expect(r.taxOnIncome).toBe(61_500);
    expect(r.rebate87A).toBe(51_500); // tax limited to the ₹10,000 earned above the limit
    expect(r.totalTax).toBe(10_400); // + 4% cess
  });

  it('charges slab tax plus cess beyond the relief band', () => {
    const r = annualTax(base({ annualGross: 1_375_000 })); // taxable 13L
    expect(r.taxOnIncome).toBe(75_000);
    expect(r.rebate87A).toBe(0);
    expect(r.totalTax).toBe(78_000);
  });

  it('ignores old-regime declarations', () => {
    const r = annualTax(base({ annualGross: 1_500_000, annualBasic: 750_000, annualHra: 300_000, declarations: { section80C: 150_000, section80D: 25_000, annualRentPaid: 400_000, metroCity: true, homeLoanInterest: 200_000, otherDeductions: 0 } }));
    expect(r.exemptions.hra).toBe(0);
    expect(r.deductions.section80C).toBe(0);
    expect(r.taxableIncome).toBe(1_425_000);
  });

  it('adds a surcharge above ₹50L', () => {
    const r = annualTax(base({ annualGross: 6_075_000 })); // taxable 60L
    expect(r.surcharge).toBeGreaterThan(0);
    expect(r.surcharge).toBe(Math.round(r.taxOnIncome * 0.1));
  });
});

describe('income tax — old regime', () => {
  it('uses old slabs and the ₹50k standard deduction', () => {
    const r = annualTax(base({ regime: 'OLD', annualGross: 1_000_000 })); // taxable 9.5L
    expect(r.taxableIncome).toBe(950_000);
    expect(r.taxOnIncome).toBe(102_500);
    expect(r.totalTax).toBe(106_600);
  });

  it('caps 80C at ₹1.5L including employee PF', () => {
    const r = annualTax(base({ regime: 'OLD', annualGross: 1_200_000, annualEmployeePf: 50_000, declarations: { section80C: 150_000, section80D: 0, annualRentPaid: 0, metroCity: false, homeLoanInterest: 0, otherDeductions: 0 } }));
    expect(r.deductions.section80C).toBe(150_000);
  });

  it('exempts HRA as the least of actual HRA, rent − 10% basic and 50%/40% of basic', () => {
    const decl = { section80C: 0, section80D: 0, annualRentPaid: 300_000, metroCity: true, homeLoanInterest: 0, otherDeductions: 0 };
    const metro = annualTax(base({ regime: 'OLD', annualGross: 1_200_000, annualBasic: 600_000, annualHra: 240_000, declarations: decl }));
    expect(metro.exemptions.hra).toBe(240_000);
    const lowRent = annualTax(base({ regime: 'OLD', annualGross: 1_200_000, annualBasic: 600_000, annualHra: 240_000, declarations: { ...decl, annualRentPaid: 120_000 } }));
    expect(lowRent.exemptions.hra).toBe(60_000);
  });

  it('gives the full ₹12,500 rebate up to ₹5L taxable', () => {
    expect(annualTax(base({ regime: 'OLD', annualGross: 550_000 })).totalTax).toBe(0);
  });
});
