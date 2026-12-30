import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AnnouncementEvents, type AnnouncementEvent } from '../../announcements';
import { AttendanceEvents, type RegularizationEvent } from '../../attendance';
import { EmployeesFacade } from '../../employees';
import { ExpenseEvents, type ExpenseEvent } from '../../expenses';
import { IdentityFacade } from '../../identity';
import { LeaveEvents, type LeaveEvent } from '../../leave';
import { MeetingEvents, type MeetingEvent } from '../../meetings';
import { MONTHS, PayrollEvents, type PayrollRunEvent } from '../../payroll';
import { TaskEvents, type TaskEvent } from '../../tasks';
import { TicketEvents, type TicketEvent } from '../../tickets';
import { OrganizationFacade } from '../../organization';
import { P, readableDate, readableDateTime, rolesWith, unique } from '../../../shared';
import { NotificationsService, type NotifyInput } from './notifications.service';

const range = (e: { fromDate: Date; toDate: Date }) => unique([readableDate(e.fromDate), readableDate(e.toDate)]).join(' to ');
const monthOf = (e: PayrollRunEvent) => `${MONTHS[e.month - 1]} ${e.year}`;

/**
 * Translates domain events from every module into user notifications. Feature modules
 * never call this module — they publish events and this module decides who to tell.
 */
@Injectable()
export class NotificationListeners {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly identity: IdentityFacade,
    private readonly employees: EmployeesFacade,
    private readonly org: OrganizationFacade,
  ) {}

  private async when(companyId: string, instant: Date) {
    return readableDateTime(instant, (await this.org.policy(companyId)).timezone);
  }

  private send(e: { companyId: string }, type: string, userIds: string[], message: Pick<NotifyInput, 'title' | 'body' | 'link' | 'email'>) {
    return this.notifications.notify({ companyId: e.companyId, type, userIds, ...message });
  }

  /** Logins of these employees, leaving out the person who caused the event. */
  private async usersFor(employeeIds: Array<string | null | undefined>, exceptUserId?: string) {
    const ids = employeeIds.filter((x): x is string => !!x);
    const map = await this.identity.userIdsForEmployees(ids);
    return ids.map((id) => map.get(id)).filter((x): x is string => !!x && x !== exceptUserId);
  }

  /** The person's manager, or HR when they have none. */
  private reviewers(e: { companyId: string; managerId?: string | null }) {
    return e.managerId ? this.usersFor([e.managerId]) : this.hr(e.companyId);
  }

  private hr(companyId: string) {
    return this.identity.userIdsWithRoles(companyId, ['HR_MANAGER']);
  }

  // ── Leave ──
  @OnEvent(LeaveEvents.Requested)
  async leaveRequested(e: LeaveEvent) {
    await this.send(e, 'leave', await this.reviewers(e), { title: `Leave request from ${e.employeeName}`, body: `${e.days} day(s) of ${e.leaveType} leave, ${range(e)} (${e.code})`, link: '/leave?tab=approvals' });
  }

  @OnEvent(LeaveEvents.ManagerApproved)
  async leaveManagerApproved(e: LeaveEvent) {
    await this.send(e, 'leave', await this.hr(e.companyId), { title: `Leave awaiting HR approval: ${e.employeeName}`, body: `${e.code} — ${e.leaveType}, ${range(e)}. Approved by manager.`, link: '/leave?tab=approvals' });
    await this.send(e, 'leave', await this.usersFor([e.employeeId]), { title: `Your manager approved ${e.code}`, body: 'It is now with HR for final approval.', link: '/leave' });
  }

  @OnEvent(LeaveEvents.Approved)
  async leaveApproved(e: LeaveEvent) {
    await this.send(e, 'leave', await this.usersFor([e.employeeId]), { title: `Leave approved: ${e.code}`, body: `${e.leaveType} leave for ${range(e)} has been approved.`, link: '/leave', email: true });
  }

  @OnEvent(LeaveEvents.Rejected)
  async leaveRejected(e: LeaveEvent) {
    await this.send(e, 'leave', await this.usersFor([e.employeeId]), { title: `Leave rejected: ${e.code}`, body: e.note ? `Reason: ${e.note}` : undefined, link: '/leave', email: true });
  }

  // ── Attendance ──
  @OnEvent(AttendanceEvents.RegularizationRequested)
  async regularizationRequested(e: RegularizationEvent) {
    await this.send(e, 'attendance', await this.reviewers(e), { title: `Attendance correction from ${e.employeeName}`, body: `For ${readableDate(e.date)}`, link: '/attendance?tab=approvals' });
  }

  @OnEvent(AttendanceEvents.RegularizationReviewed)
  async regularizationReviewed(e: RegularizationEvent) {
    await this.send(e, 'attendance', await this.usersFor([e.employeeId]), { title: `Attendance correction ${e.status.toLowerCase()}`, body: `${readableDate(e.date)}${e.note ? ` — ${e.note}` : ''}`, link: '/attendance' });
  }

  // ── Expenses ──
  @OnEvent(ExpenseEvents.Submitted)
  async expenseSubmitted(e: ExpenseEvent) {
    const approvers = await this.identity.userIdsWithRoles(e.companyId, rolesWith(P.ExpensesApprove));
    await this.send(e, 'expense', approvers, { title: `Expense claim from ${e.employeeName}`, body: `${e.code}: ₹${e.amount.toLocaleString('en-IN')}`, link: '/expenses?tab=approvals' });
  }

  @OnEvent(ExpenseEvents.Reviewed)
  async expenseReviewed(e: ExpenseEvent) {
    await this.send(e, 'expense', await this.usersFor([e.employeeId]), { title: `Expense ${e.code} ${e.status.toLowerCase()}`, body: e.status === 'APPROVED' ? 'It will be reimbursed with your next salary.' : (e.note ?? undefined), link: '/expenses' });
  }

  // ── Payroll ──
  @OnEvent(PayrollEvents.Processed)
  async payrollProcessed(e: PayrollRunEvent) {
    const approvers = await this.identity.userIdsWithRoles(e.companyId, rolesWith(P.PayrollApprove));
    await this.send(e, 'payroll', approvers, { title: `Payroll ready for approval — ${monthOf(e)}`, body: `${e.code}: ${e.employeeIds.length} payslips`, link: '/payroll' });
  }

  @OnEvent(PayrollEvents.Approved)
  async payrollApproved(e: PayrollRunEvent) {
    await this.send(e, 'payroll', await this.hr(e.companyId), { title: `Payroll approved — ${monthOf(e)}`, body: `${e.code} can now be disbursed.`, link: '/payroll' });
  }

  @OnEvent(PayrollEvents.Disbursed)
  async payrollDisbursed(e: PayrollRunEvent) {
    await this.send(e, 'payroll', await this.usersFor(e.employeeIds), { title: `Your payslip for ${monthOf(e)} is ready`, link: '/payslip', email: true });
  }

  // ── Tasks ──
  @OnEvent(TaskEvents.Assigned)
  async taskAssigned(e: TaskEvent) {
    await this.send(e, 'task', await this.usersFor([e.assigneeId]), { title: `New task: ${e.title}`, body: `${e.code}, assigned by ${e.actorName}`, link: `/tasks?task=${e.taskId}` });
  }

  @OnEvent(TaskEvents.Commented)
  async taskCommented(e: TaskEvent) {
    const assignee = await this.usersFor([e.assigneeId]);
    const to = [...assignee, e.createdByUserId].filter((u) => u !== e.actorUserId);
    await this.send(e, 'task', to, { title: `${e.actorName} commented on ${e.code}`, body: e.comment?.slice(0, 140), link: `/tasks?task=${e.taskId}` });
  }

  @OnEvent(TaskEvents.Completed)
  async taskCompleted(e: TaskEvent) {
    if (e.createdByUserId === e.actorUserId) return;
    await this.send(e, 'task', [e.createdByUserId], { title: `Task completed: ${e.title}`, body: `${e.code} by ${e.actorName}`, link: `/tasks?task=${e.taskId}` });
  }

  // ── Tickets ──
  @OnEvent(TicketEvents.Created)
  async ticketCreated(e: TicketEvent) {
    const managers = await this.identity.userIdsWithRoles(e.companyId, rolesWith(P.TicketsManage));
    await this.send(e, 'ticket', managers.filter((u) => u !== e.actorUserId), { title: `New ticket ${e.code}`, body: e.title, link: `/tickets?ticket=${e.ticketId}` });
  }

  @OnEvent(TicketEvents.Assigned)
  async ticketAssigned(e: TicketEvent) {
    await this.send(e, 'ticket', await this.usersFor([e.assigneeId], e.actorUserId), { title: `Ticket assigned to you: ${e.code}`, body: e.title, link: `/tickets?ticket=${e.ticketId}` });
  }

  @OnEvent(TicketEvents.TesterAssigned)
  async ticketTester(e: TicketEvent) {
    await this.send(e, 'ticket', await this.usersFor([e.testerId], e.actorUserId), { title: `You are the tester for ${e.code}`, body: e.title, link: `/tickets?ticket=${e.ticketId}` });
  }

  @OnEvent(TicketEvents.StatusChanged)
  async ticketStatus(e: TicketEvent) {
    if (e.status === 'RESOLVED' && e.testerId && e.testerId !== e.raisedById) {
      const tester = await this.usersFor([e.testerId], e.actorUserId);
      await this.send(e, 'ticket', tester, { title: `Ready to test: ${e.code}`, body: e.title, link: `/tickets?ticket=${e.ticketId}` });
    }
    await this.send(e, 'ticket', await this.usersFor([e.raisedById, e.assigneeId], e.actorUserId), { title: `${e.code} is now ${e.status.replace('_', ' ').toLowerCase()}`, body: e.title, link: `/tickets?ticket=${e.ticketId}` });
  }

  @OnEvent(TicketEvents.Commented)
  async ticketComment(e: TicketEvent) {
    await this.send(e, 'ticket', await this.usersFor([e.raisedById, e.assigneeId, e.testerId], e.actorUserId), { title: `New comment on ${e.code}`, body: e.title, link: `/tickets?ticket=${e.ticketId}` });
  }

  // ── Communication ──
  @OnEvent(AnnouncementEvents.Published)
  async announcement(e: AnnouncementEvent) {
    const employeeIds = await this.employees.activeIds(e.companyId, e.departmentId ?? undefined);
    await this.send(e, 'announcement', await this.usersFor(employeeIds, e.authorUserId), { title: e.pinned ? `📌 ${e.title}` : e.title, link: '/announcements' });
  }

  @OnEvent(MeetingEvents.Scheduled)
  async meetingScheduled(e: MeetingEvent) {
    await this.send(e, 'meeting', await this.usersFor(e.participantIds, e.actorUserId), { title: `Meeting invite: ${e.title}`, body: await this.when(e.companyId, e.startAt), link: '/meetings', email: true });
  }

  @OnEvent(MeetingEvents.Updated)
  async meetingUpdated(e: MeetingEvent) {
    await this.send(e, 'meeting', await this.usersFor(e.participantIds, e.actorUserId), { title: `Meeting updated: ${e.title}`, body: await this.when(e.companyId, e.startAt), link: '/meetings' });
  }

  @OnEvent(MeetingEvents.Cancelled)
  async meetingCancelled(e: MeetingEvent) {
    await this.send(e, 'meeting', await this.usersFor(e.participantIds, e.actorUserId), { title: `Meeting cancelled: ${e.title}`, link: '/meetings', email: true });
  }
}
