export const PayrollEvents = {
  Processed: 'payroll.processed',
  Approved: 'payroll.approved',
  Disbursed: 'payroll.disbursed',
  Deleted: 'payroll.deleted',
} as const;

export interface PayrollRunEvent {
  companyId: string;
  runId: string;
  code: string;
  year: number;
  month: number;
  employeeIds: string[];
  payslipIds: string[];
}
