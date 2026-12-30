import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ExpenseClaim, ExpenseStatus, Prisma } from '../../../generated/prisma/client';
import { addDays, dateOnly, P, PageQuery, paged, PrismaService, RequestContext, SequenceService, skipTake, StorageService, todayIn, fullName, orNotFound } from '../../../shared';
import { AuditService } from '../../audit';
import { OrganizationFacade } from '../../organization';
import { EXPENSE_CATEGORIES, ExpenseEvents, type ExpenseEvent } from '../events';

const INCLUDE = { employee: { select: { id: true, code: true, firstName: true, lastName: true, department: { select: { name: true } } } } } satisfies Prisma.ExpenseClaimInclude;
type ClaimWithEmployee = Omit<ExpenseClaim, 'amount'> & { amount: number; employee: { firstName: string; lastName: string } };

/** Claims are for recent spending; older bills need a word with HR first. */
const MAX_CLAIM_AGE_DAYS = 365;

/** Money is stored to the paisa as a decimal; the API sends it as a plain number. */
const view = <T extends { amount: Prisma.Decimal }>(c: T) => ({ ...c, amount: Number(c.amount) });

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly storage: StorageService,
    private readonly org: OrganizationFacade,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  async submit(input: { category: string; amount: number; expenseDate: string; description: string }, receipt?: Express.Multer.File) {
    if (!EXPENSE_CATEGORIES.includes(input.category)) throw new BadRequestException('Unknown category');
    const companyId = this.ctx.companyId;
    const policy = await this.org.policy(companyId);
    const date = dateOnly(input.expenseDate);
    const today = todayIn(policy.timezone);
    if (date > today) throw new BadRequestException('Expense date cannot be in the future');
    if (date < addDays(today, -MAX_CLAIM_AGE_DAYS)) throw new BadRequestException('Expenses older than one year cannot be claimed');
    const receiptKey = receipt ? await this.storage.put(`${companyId}/expenses`, receipt) : null;
    const code = await this.sequences.code(companyId, 'EXP', 4, date.getUTCFullYear());
    const claim = view(await this.prisma.db.expenseClaim.create({
      data: {
        companyId, code, employeeId: this.ctx.employeeId, category: input.category, amount: input.amount,
        expenseDate: date, description: input.description.trim(), receiptKey, receiptName: receipt?.originalname.slice(0, 200),
      },
      include: INCLUDE,
    }));
    await this.emit(ExpenseEvents.Submitted, claim);
    return claim;
  }

  async mine() {
    return (await this.prisma.db.expenseClaim.findMany({ where: { employeeId: this.ctx.employeeId }, include: INCLUDE, orderBy: { createdAt: 'desc' } })).map(view);
  }

  async list(q: PageQuery & { status?: ExpenseStatus }) {
    const where: Prisma.ExpenseClaimWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.search ? { OR: [{ code: { contains: q.search, mode: 'insensitive' } }, { description: { contains: q.search, mode: 'insensitive' } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.db.expenseClaim.findMany({ where, include: INCLUDE, orderBy: { createdAt: 'desc' }, ...skipTake(q) }),
      this.prisma.db.expenseClaim.count({ where }),
    ]);
    return paged(items.map(view), total, q);
  }

  async review(id: string, approve: boolean, note?: string) {
    const claim = await this.find(id);
    if (claim.status !== 'PENDING') throw new BadRequestException(`Claim is already ${claim.status.toLowerCase()}`);
    if (claim.employeeId === this.ctx.actor.employeeId) throw new ForbiddenException('You cannot review your own claim');
    if (!approve && !note) throw new BadRequestException('Give a reason when rejecting');
    const updated = view(await this.prisma.db.expenseClaim.update({
      where: { id },
      data: { status: approve ? 'APPROVED' : 'REJECTED', reviewerUserId: this.ctx.actor.userId, reviewedAt: new Date(), reviewNote: note },
      include: INCLUDE,
    }));
    await this.audit.record({ action: `expense.${approve ? 'approved' : 'rejected'}`, entity: 'ExpenseClaim', entityId: id, summary: `${claim.code} ₹${claim.amount} ${approve ? 'approved' : 'rejected'}` });
    await this.emit(ExpenseEvents.Reviewed, updated, note);
    return updated;
  }

  async withdraw(id: string) {
    const claim = await this.find(id);
    if (claim.employeeId !== this.ctx.actor.employeeId) throw new ForbiddenException();
    if (claim.status !== 'PENDING') throw new BadRequestException('Only pending claims can be withdrawn');
    await this.prisma.db.expenseClaim.delete({ where: { id } });
    if (claim.receiptKey) await this.storage.remove(claim.receiptKey);
  }

  async receipt(id: string) {
    const claim = await this.find(id);
    if (claim.employeeId !== this.ctx.actor.employeeId && !this.ctx.can(P.ExpensesApprove)) throw new ForbiddenException();
    if (!claim.receiptKey) throw new NotFoundException('No receipt attached');
    return { name: claim.receiptName ?? 'receipt', stream: await this.storage.stream(claim.receiptKey) };
  }

  private async find(id: string): Promise<ClaimWithEmployee> {
    const c = orNotFound(await this.prisma.db.expenseClaim.findUnique({ where: { id }, include: INCLUDE }), 'Expense claim');
    return view(c);
  }

  private async emit(name: string, c: ClaimWithEmployee, note?: string) {
    await this.events.emitAsync(name, {
      companyId: c.companyId, claimId: c.id, code: c.code, employeeId: c.employeeId,
      employeeName: fullName(c.employee), amount: c.amount, status: c.status, note,
    } satisfies ExpenseEvent);
  }
}
