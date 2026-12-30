export const AttendanceEvents = {
  RegularizationRequested: 'attendance.regularization_requested',
  RegularizationReviewed: 'attendance.regularization_reviewed',
} as const;

export interface RegularizationEvent {
  companyId: string;
  requestId: string;
  employeeId: string;
  employeeName: string;
  managerId: string | null;
  date: Date;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note?: string | null;
}
