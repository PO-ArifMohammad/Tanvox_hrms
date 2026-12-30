import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { EmployeeStatus, Prisma, Role } from '../../../generated/prisma/client';
import {
  dateOnly, fullName, isoDate, matchAllWords, orNotFound, P, PageQuery, paged, PrismaService, RequestContext, SequenceService, skipTake, toCsv, todayIn, unique,
} from '../../../shared';
import { AuditService } from '../../audit';
import { IdentityFacade, type CreatedAccount } from '../../identity';
import { OrganizationFacade } from '../../organization';
import { PlatformFacade } from '../../platform';
import { createsCycle } from '../domain/reporting-line';
import { EmployeeEvents, type EmployeeCreatedEvent } from '../events';
import { EmployeesFacade } from './employees.facade';
import { LoginPolicyService } from './login-policy.service';

export interface EmployeeInput {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
  departmentId: string;
  designationId: string;
  /** "Other" designation typed by the creator; found or created for the company. */
  newDesignation?: string;
  managerId?: string | null;
  joinedOn: string;
  employmentType?: 'FULL_TIME' | 'CONTRACT' | 'INTERN';
  shift?: 'GENERAL' | 'A' | 'B' | 'NIGHT';
  aadhaar?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  address?: string | null;
  pan?: string | null;
  uan?: string | null;
  esiNumber?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
  ifsc?: string | null;
  taxRegime?: 'OLD' | 'NEW';
  role?: Role;
  monthlyGross?: number;
}

export interface EmployeeListQuery extends PageQuery {
  departmentId?: string;
  status?: EmployeeStatus;
  managerId?: string;
}

const LIST_SELECT = {
  id: true, code: true, firstName: true, lastName: true, email: true, mobile: true, status: true, joinedOn: true,
  employmentType: true, managerId: true,
  department: { select: { id: true, name: true } },
  designation: { select: { id: true, name: true } },
  manager: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.EmployeeSelect;

/** Statutory & bank details are collected for full-time employees only (not interns or contract staff). */
const FULL_TIME_ONLY = ['aadhaar', 'pan', 'uan', 'esiNumber', 'bankName', 'bankAccount', 'ifsc'] as const;

const SENSITIVE_FIELDS = ['aadhaar', 'pan', 'uan', 'esiNumber', 'bankName', 'bankAccount', 'ifsc', 'dateOfBirth', 'address'] as const;

/** Interns and contract staff: whatever was typed for the full-time-only fields is cleared. */
function keepAllowedFields<T extends Partial<EmployeeInput>>(input: T, employmentType: string): T {
  if (employmentType === 'FULL_TIME') return input;
  return { ...input, ...Object.fromEntries(FULL_TIME_ONLY.map((field) => [field, null])) };
}

/** Employee records: the directory, profiles, and creating and editing people. */
@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly sequences: SequenceService,
    private readonly identity: IdentityFacade,
    private readonly org: OrganizationFacade,
    private readonly platform: PlatformFacade,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
    private readonly facade: EmployeesFacade,
    private readonly logins: LoginPolicyService,
  ) {}

  // ── Queries ───────────────────────────────────────────────

  async list(q: EmployeeListQuery) {
    const fullAccess = this.ctx.can(P.EmployeesView);
    const where: Prisma.EmployeeWhereInput = {
      // Directory-only callers (plain employees picking a meeting participant) only see colleagues still here.
      status: fullAccess ? (q.status ?? { not: 'EXITED' }) : 'ACTIVE',
      ...(q.departmentId ? { departmentId: q.departmentId } : {}),
      ...(q.managerId ? { managerId: q.managerId } : {}),
      AND: matchAllWords<Prisma.EmployeeWhereInput>(q.search, (c) => [{ firstName: c }, { lastName: c }, { email: c }, { code: c }]),
    };
    const [rows, total] = await Promise.all([
      this.prisma.db.employee.findMany({ where, select: LIST_SELECT, orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }], ...skipTake(q) }),
      this.prisma.db.employee.count({ where }),
    ]);
    // Directory view: work contact and reporting line only (enough for search, pickers and the org chart).
    const items = rows.map((r) => (fullAccess ? r : { id: r.id, code: r.code, firstName: r.firstName, lastName: r.lastName, email: r.email, managerId: r.managerId, department: r.department, designation: r.designation }));
    return paged(items, total, q);
  }

  /** Team view: the given employees (a manager's reporting line), with directory fields only. */
  byIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.prisma.db.employee.findMany({ where: { id: { in: ids } }, select: LIST_SELECT, orderBy: { firstName: 'asc' } });
  }

  async get(id: string) {
    const actor = this.ctx.actor;
    const isSelf = actor.employeeId === id;
    if (!isSelf && !this.ctx.can(P.EmployeesView)) {
      // Managers may open profiles of people in their reporting line.
      const managed = !!actor.employeeId && this.ctx.can(P.TeamView) && (await this.facade.managerChain(this.ctx.companyId, id)).includes(actor.employeeId);
      if (!managed) throw new ForbiddenException('You can only view your own profile');
    }
    const employee = orNotFound(await this.prisma.db.employee.findUnique({
      where: { id },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        manager: { select: { id: true, code: true, firstName: true, lastName: true } },
        reports: { where: { status: { not: 'EXITED' } }, select: { id: true, code: true, firstName: true, lastName: true } },
      },
    }), 'Employee');

    const canSeeSensitive = isSelf || this.ctx.can(P.EmployeesSensitive);
    const result: Record<string, unknown> = { ...employee };
    if (!canSeeSensitive) for (const f of SENSITIVE_FIELDS) delete result[f];
    const account = await this.identity.accountFor(id);
    if (this.ctx.can(P.EmployeesManage) || this.ctx.can(P.LoginsCreate) || isSelf) result.account = account;
    if (canSeeSensitive) result.portalRole = account?.role ?? null;
    return result;
  }

  async exportCsv(): Promise<string> {
    const rows = await this.prisma.db.employee.findMany({
      where: { status: { not: 'EXITED' } },
      include: { department: true, designation: true, manager: { select: { code: true } } },
      orderBy: { code: 'asc' },
    });
    return toCsv(
      ['Code', 'First name', 'Last name', 'Email', 'Mobile', 'Department', 'Designation', 'Manager', 'Joined on', 'Employment type', 'Status'],
      rows.map((e) => [e.code, e.firstName, e.lastName, e.email, e.mobile.replace(/-/g, ' '), e.department.name, e.designation.name, e.manager?.code, isoDate(e.joinedOn), e.employmentType, e.status]),
    );
  }

  /** People on projects the employee leads or manages. */
  async projectTeamIds(employeeId: string): Promise<string[]> {
    const rows = await this.prisma.db.projectMember.findMany({
      where: { project: { status: { not: 'COMPLETED' }, OR: [{ leadId: employeeId }, { members: { some: { employeeId, role: { in: ['Lead', 'Manager'] } } } }] } },
      select: { employeeId: true },
    });
    return unique(rows.map((r) => r.employeeId));
  }

  // ── Commands ──────────────────────────────────────────────

  /** Create from the API: the caller may only create logins for the roles CREATES_LOGINS_FOR gives them. */
  async createAsActor(input: EmployeeInput) {
    const role = input.role ?? 'EMPLOYEE';
    this.logins.assertCanCreateLogin(role);
    return this.create({ ...input, role });
  }

  /** A typed-in ("Other") designation replaces the picked one. Called last, so nothing is created for a rejected form. */
  private async withDesignation<T extends Partial<EmployeeInput>>(companyId: string, input: T): Promise<T> {
    if (!input.newDesignation?.trim()) return input;
    return { ...input, designationId: await this.resolveDesignation(companyId, input.newDesignation) };
  }

  /** Finds the company's designation with this name (any case) or creates it. */
  private async resolveDesignation(companyId: string, rawName: string) {
    const name = rawName.trim().replace(/\s+/g, ' ');
    const existing = await this.prisma.unscoped.designation.findFirst({ where: { companyId, name: { equals: name, mode: 'insensitive' } } });
    if (existing) {
      if (!existing.isActive) await this.prisma.unscoped.designation.update({ where: { id: existing.id }, data: { isActive: true } });
      return existing.id;
    }
    const created = await this.prisma.unscoped.designation.create({ data: { companyId, name } });
    await this.audit.record({ companyId, action: 'designation.created', entity: 'Designation', entityId: created.id, summary: `Designation "${name}" added while creating an employee` });
    return created.id;
  }

  async create(input: EmployeeInput, companyId = this.ctx.companyId): Promise<{ employee: { id: string; code: string }; account: CreatedAccount }> {
    if (input.role === 'SUPER_ADMIN') throw new BadRequestException('Invalid role');
    await this.platform.assertRoomForEmployee(companyId);
    await this.assertPlacement(companyId, input);
    await this.assertPersonDates(companyId, input.dateOfBirth, input.joinedOn);
    input = keepAllowedFields(await this.withDesignation(companyId, input), input.employmentType ?? 'FULL_TIME');

    const company = await this.platform.company(companyId);
    const result = await this.prisma.unscoped.$transaction(async (tx) => {
      const code = await this.sequences.code(companyId, 'EMP', 4, undefined, tx as never);
      const employee = await tx.employee.create({
        data: {
          companyId,
          code,
          ...this.toData(input),
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email.trim().toLowerCase(),
          mobile: input.mobile,
          departmentId: input.departmentId,
          designationId: input.designationId,
          joinedOn: dateOnly(input.joinedOn),
        },
      });
      const account = await this.identity.createAccount(
        { email: input.email, role: input.role ?? 'EMPLOYEE', companyId, employeeId: employee.id, name: fullName(input) },
        tx as never,
      );
      return { employee, account };
    });

    await this.events.emitAsync(EmployeeEvents.Created, {
      companyId, employeeId: result.employee.id, joinedOn: result.employee.joinedOn, monthlyGross: input.monthlyGross,
    } satisfies EmployeeCreatedEvent);
    this.identity.sendWelcome(result.account, input.firstName, company.name);
    await this.audit.record({
      companyId, action: 'employee.created', entity: 'Employee', entityId: result.employee.id,
      summary: `${result.employee.code} ${fullName(input)} onboarded as ${input.role ?? 'EMPLOYEE'}`,
    });
    return { employee: { id: result.employee.id, code: result.employee.code }, account: result.account };
  }

  async update(id: string, input: Partial<EmployeeInput>) {
    const companyId = this.ctx.companyId;
    const before = orNotFound(await this.prisma.db.employee.findUnique({ where: { id } }), 'Employee');
    if (before.status === 'EXITED') throw new BadRequestException('Exited employees cannot be edited');
    // CEO and COO look after the logins they create (role and e-mail); the rest of the profile is HR's.
    if (!this.ctx.can(P.EmployeesManage) && Object.entries(input).some(([k, v]) => v !== undefined && k !== 'role' && k !== 'email')) {
      throw new ForbiddenException('You can change only the role and the login email. Other details are edited by HR.');
    }
    const emailChanged = !!input.email && input.email.trim().toLowerCase() !== before.email.toLowerCase();
    if (emailChanged) {
      await this.logins.assertControlsLogin(id, 'change their login email');
      await this.identity.assertEmailFree(input.email!, id);
    }
    if (input.dateOfBirth || input.joinedOn) {
      const bornOn = before.dateOfBirth ? isoDate(before.dateOfBirth) : null;
      await this.assertPersonDates(companyId, input.dateOfBirth === undefined ? bornOn : input.dateOfBirth, input.joinedOn ?? isoDate(before.joinedOn));
    }
    await this.assertPlacement(companyId, input);
    if (input.managerId && (await this.wouldLoop(companyId, id, input.managerId))) throw new BadRequestException('This manager would create a circular reporting line');
    if (input.role) await this.logins.assertCanChangeRole(id, input.role);
    input = keepAllowedFields(await this.withDesignation(companyId, input), input.employmentType ?? before.employmentType);
    const { role, monthlyGross: _ignored, joinedOn, ...rest } = input;
    const updated = await this.prisma.db.employee.update({
      where: { id },
      data: { ...this.toData(rest), ...(joinedOn ? { joinedOn: dateOnly(joinedOn) } : {}) },
    });
    if (emailChanged) await this.identity.updateEmailForEmployee(id, input.email!);
    if (role) await this.identity.setRoleForEmployee(id, role);
    await this.audit.record({ action: 'employee.updated', entity: 'Employee', entityId: id, summary: `${before.code} profile updated`, before: this.auditable(before), after: { ...rest, role } });
    return updated;
  }

  async updateSelf(input: { mobile?: string; address?: string | null }) {
    const id = this.ctx.employeeId;
    return this.prisma.db.employee.update({ where: { id }, data: { mobile: input.mobile, address: input.address } });
  }

  // ── Helpers ───────────────────────────────────────────────

  private toData(input: Partial<EmployeeInput>) {
    const { role: _r, monthlyGross: _m, joinedOn: _j, newDesignation: _d, dateOfBirth, email, pan, ifsc, ...rest } = input;
    return {
      ...rest,
      ...(email ? { email: email.trim().toLowerCase() } : {}),
      ...(pan !== undefined ? { pan: pan ? pan.toUpperCase() : null } : {}),
      ...(ifsc !== undefined ? { ifsc: ifsc ? ifsc.toUpperCase() : null } : {}),
      ...(dateOfBirth !== undefined ? { dateOfBirth: dateOfBirth ? dateOnly(dateOfBirth) : null } : {}),
    };
  }

  private auditable(e: Record<string, unknown>) {
    const copy = { ...e };
    if (copy.bankAccount) copy.bankAccount = `••••${String(copy.bankAccount).slice(-4)}`;
    return copy;
  }

  private async assertPersonDates(companyId: string, dateOfBirth: string | null | undefined, joinedOn: string) {
    const joined = dateOnly(joinedOn);
    if (!dateOfBirth) return;
    const born = dateOnly(dateOfBirth);
    const { timezone } = await this.org.policy(companyId);
    if (born >= todayIn(timezone)) throw new BadRequestException('Date of birth must be in the past');
    if (born >= joined) throw new BadRequestException('Date of birth must be before the joining date');
  }

  /** Department, designation and manager must exist and be active in this company. */
  private async assertPlacement(companyId: string, input: Partial<EmployeeInput>) {
    await Promise.all([
      input.departmentId && this.org.assertDepartment(companyId, input.departmentId),
      input.designationId && !input.newDesignation?.trim() && this.org.assertDesignation(companyId, input.designationId),
      input.managerId && this.assertManager(companyId, input.managerId),
    ]);
  }

  private async wouldLoop(companyId: string, employeeId: string, managerId: string) {
    // The whole chain is read at once; the rule then walks it in memory.
    const chain = [managerId, ...(await this.facade.managerChain(companyId, managerId))];
    return createsCycle(employeeId, managerId, async (id) => chain[chain.indexOf(id) + 1] ?? null);
  }

  private async assertManager(companyId: string, managerId: string) {
    const m = await this.prisma.unscoped.employee.findFirst({ where: { id: managerId, companyId, status: 'ACTIVE' }, select: { id: true } });
    if (!m) throw new BadRequestException('Manager must be an active employee');
  }

}
