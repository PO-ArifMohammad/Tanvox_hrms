export const LeaveEvents = {
  Requested: 'leave.requested',
  ManagerApproved: 'leave.manager_approved',
  Approved: 'leave.approved',
  Rejected: 'leave.rejected',
  Cancelled: 'leave.cancelled',
} as const;

export interface LeaveEvent {
  companyId: string;
  requestId: string;
  code: string;
  employeeId: string;
  employeeName: string;
  leaveType: string;
  fromDate: Date;
  toDate: Date;
  days: number;
  halfDay: boolean;
  /** For WFH-type leave — attendance marks the day as worked, not as leave */
  countsAsPresent: boolean;
  managerId: string | null;
  /** Set on rejections */
  note?: string | null;
  /** For cancellations of already-approved leave */
  wasApproved?: boolean;
}
