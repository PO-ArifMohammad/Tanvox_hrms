import { professionalTax } from '../statutory/professional-tax';
import { esi, providentFund } from '../statutory/social-security';

describe('provident fund', () => {
  it('restricts wages to the ₹15,000 ceiling when capped', () => {
    const pf = providentFund(40_000, true);
    expect(pf.pfWages).toBe(15_000);
    expect(pf.employee).toBe(1_800);
    expect(pf.employerEps).toBe(1_250);
    expect(pf.employerEpf).toBe(550);
  });

  it('uses actual basic when uncapped, EPS still limited to ₹1,250', () => {
    const pf = providentFund(40_000, false);
    expect(pf.employee).toBe(4_800);
    expect(pf.employerEps).toBe(1_250);
    expect(pf.employerTotal).toBe(4_800);
  });
});

describe('ESI', () => {
  it('applies up to ₹21,000 gross and rounds contributions up', () => {
    expect(esi(18_500, 18_500)).toEqual({ applicable: true, employee: 139, employer: 602 });
  });
  it('does not apply above the ceiling', () => {
    expect(esi(21_001, 21_001).applicable).toBe(false);
  });
});

describe('professional tax', () => {
  it('Karnataka: ₹200 a month, ₹300 in February, nil below ₹25,000', () => {
    expect(professionalTax('KA', 30_000, 3)).toBe(200);
    expect(professionalTax('KA', 30_000, 2)).toBe(300);
    expect(professionalTax('KA', 24_000, 3)).toBe(0);
  });
  it('Maharashtra exempts women up to ₹25,000', () => {
    expect(professionalTax('MH', 24_000, 5, 'Female')).toBe(0);
    expect(professionalTax('MH', 24_000, 5, 'Male')).toBe(200);
  });
  it('is nil in states that do not levy it', () => {
    expect(professionalTax('DL', 100_000, 5)).toBe(0);
  });
});
