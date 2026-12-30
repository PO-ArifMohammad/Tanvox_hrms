/**
 * Employees' Provident Fund (EPF & MP Act) and Employees' State Insurance (ESI Act).
 */

export const PF = {
  wageCeiling: 15_000,
  employeeRate: 0.12,
  employerRate: 0.12,
  /** Employer share diverted to the pension scheme, itself capped at 8.33% of ₹15,000 */
  epsRate: 0.0833,
  epsMax: 1_250,
};

export const ESI = {
  wageCeiling: 21_000,
  employeeRate: 0.0075,
  employerRate: 0.0325,
};

export interface PfResult {
  pfWages: number;
  employee: number;
  employerEpf: number;
  employerEps: number;
  employerTotal: number;
}

/** PF on the earned basic (+DA) for the month, optionally restricted to the statutory ceiling. */
export function providentFund(earnedBasic: number, capAtCeiling: boolean): PfResult {
  const pfWages = Math.round(capAtCeiling ? Math.min(earnedBasic, PF.wageCeiling) : earnedBasic);
  const employee = Math.round(pfWages * PF.employeeRate);
  const employerTotal = Math.round(pfWages * PF.employerRate);
  const employerEps = Math.min(PF.epsMax, Math.round(Math.min(pfWages, PF.wageCeiling) * PF.epsRate));
  return { pfWages, employee, employerEps, employerEpf: employerTotal - employerEps, employerTotal };
}

export interface EsiResult {
  applicable: boolean;
  employee: number;
  employer: number;
}

/**
 * ESI applies when the employee's monthly gross wage is within the ceiling. Contributions
 * are on wages actually earned and rounded up to the next rupee, as ESIC does.
 */
export function esi(fullMonthlyGross: number, earnedGross: number): EsiResult {
  if (fullMonthlyGross > ESI.wageCeiling || earnedGross <= 0) return { applicable: false, employee: 0, employer: 0 };
  return {
    applicable: true,
    employee: Math.ceil(earnedGross * ESI.employeeRate),
    employer: Math.ceil(earnedGross * ESI.employerRate),
  };
}
