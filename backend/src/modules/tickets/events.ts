export const TicketEvents = {
  Created: 'ticket.created',
  Assigned: 'ticket.assigned',
  TesterAssigned: 'ticket.tester_assigned',
  StatusChanged: 'ticket.status_changed',
  Commented: 'ticket.commented',
} as const;

export interface TicketEvent {
  companyId: string;
  ticketId: string;
  code: string;
  title: string;
  status: string;
  raisedById: string;
  assigneeId: string | null;
  testerId: string | null;
  actorUserId: string;
  actorName: string;
}

export const TICKET_CATEGORIES = ['IT', 'HR', 'Payroll', 'Facilities', 'Access', 'Other'];

/** Target resolution time by priority. */
export const SLA_HOURS: Record<string, number> = { CRITICAL: 4, HIGH: 24, MEDIUM: 72, LOW: 120 };
