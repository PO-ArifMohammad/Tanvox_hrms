export { PayrollModule } from './payroll.module';
export { CompensationService } from './application/compensation.service';
export { PayrollEvents, type PayrollRunEvent } from './events';
export { computePayslip, splitGross } from './domain/payslip-calculator';
export { annualTax } from './domain/statutory/income-tax';
export { MONTHS } from './application/payroll-run.service';
