import type { TicketStatus } from '../../../generated/prisma/client';

export const STATUS_LABEL: Record<TicketStatus, string> = { OPEN: 'Open', IN_PROGRESS: 'In Progress', PENDING: 'Pending', RESOLVED: 'Resolved', CLOSED: 'Closed' };

/** What the person making a change is to the ticket. */
export interface TicketParty { isManager: boolean; isAssignee: boolean; isRaiser: boolean; isTester: boolean }

export const isFinished = (status: TicketStatus) => status === 'RESOLVED' || status === 'CLOSED';

export const isOverdue = (ticket: { status: TicketStatus; dueAt: Date | null }, now: Date) => !!ticket.dueAt && ticket.dueAt < now && !isFinished(ticket.status);

/**
 * - Managers and the assignee: any move.
 * - Raiser: close a resolved ticket, or reopen a finished one.
 * - Tester: close a resolved ticket, or send it back to be worked on.
 */
export function canMoveStatus(who: TicketParty, from: TicketStatus, to: TicketStatus): boolean {
  if (who.isManager || who.isAssignee) return true;
  switch (from) {
    case 'RESOLVED':
      return (who.isRaiser && (to === 'CLOSED' || to === 'OPEN')) || (who.isTester && (to === 'CLOSED' || to === 'OPEN' || to === 'IN_PROGRESS'));
    case 'CLOSED':
      return who.isRaiser && to === 'OPEN';
    default:
      return false;
  }
}
