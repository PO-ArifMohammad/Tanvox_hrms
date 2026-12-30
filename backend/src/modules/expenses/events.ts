export const ExpenseEvents = {
  Submitted: 'expense.submitted',
  Reviewed: 'expense.reviewed',
} as const;

export interface ExpenseEvent {
  companyId: string;
  claimId: string;
  code: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REIMBURSED';
  note?: string | null;
}

export const EXPENSE_CATEGORIES = ['Travel', 'Food', 'Accommodation', 'Supplies', 'Internet & Phone', 'Training', 'Other'];
