/** Domain events published by the employees module. */
export const EmployeeEvents = {
  Created: 'employee.created',
  Exited: 'employee.exited',
} as const;

export interface EmployeeCreatedEvent {
  companyId: string;
  employeeId: string;
  joinedOn: Date;
  /** Initial monthly gross salary, if provided at onboarding — picked up by payroll. */
  monthlyGross?: number;
}

export interface EmployeeExitedEvent {
  companyId: string;
  employeeId: string;
  exitedOn: Date;
}
