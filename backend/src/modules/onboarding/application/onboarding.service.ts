import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { LEADERSHIP_ROLES, PrismaService, SequenceService, todayIn, fullName, orNotFound } from '../../../shared';
import { AuditService } from '../../audit';
import { EmployeesService } from '../../employees';
import { IdentityFacade } from '../../identity';
import { LeaveFacade } from '../../leave';
import { OrganizationFacade } from '../../organization';
import { CompensationService } from '../../payroll';
import { PlatformFacade } from '../../platform';

export interface RegisterCompanyInput {
  company: {
    name: string; legalName?: string; email: string; phone?: string; address?: string; state: string;
    gstin?: string; pan?: string; tan?: string;
  };
  planId: string;
  activation: 'TRIAL' | 'ACTIVE';
  trialDays?: number;
  admin: { firstName: string; lastName: string; email: string; mobile: string };
}

export interface CeoLoginInput {
  firstName: string;
  lastName: string;
  email: string;
  mobile: string;
}

/**
 * Company registration — the Super Admin flow:
 *   1. register the company record (with default departments, leave types, holidays, payroll settings)
 *   2. generate the CEO's credentials (shown once); the CEO then creates the CFO, COO, CTO and CIO logins
 *   3. assign the subscription plan
 *   4. activate (trial or paid)
 * Steps 1, 3 and 4 commit atomically; if creating the admin then fails, the company is rolled back.
 */
@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sequences: SequenceService,
    private readonly platform: PlatformFacade,
    private readonly org: OrganizationFacade,
    private readonly leave: LeaveFacade,
    private readonly compensation: CompensationService,
    private readonly employees: EmployeesService,
    private readonly audit: AuditService,
    private readonly identity: IdentityFacade,
  ) {}

  async register(input: RegisterCompanyInput) {
    const plan = await this.platform.plan(input.planId);
    if (!plan.isActive) throw new BadRequestException('This plan is not available');
    const adminEmail = input.admin.email.trim().toLowerCase();
    if (await this.prisma.unscoped.user.findUnique({ where: { email: adminEmail } })) {
      throw new ConflictException(`${adminEmail} already has an HRM Portal login`);
    }

    const today = todayIn('Asia/Kolkata');
    const seq = await this.sequences.next('platform', 'COMPANY');
    const code = `CO-${String(seq).padStart(4, '0')}`;
    const trialDays = input.trialDays ?? 14;

    const setup = await this.prisma.unscoped.$transaction(async (tx) => {
      const company = await this.platform.createCompany(tx as never, {
        ...input.company,
        code,
        planId: plan.id,
        status: input.activation,
        trialEndsAt: input.activation === 'TRIAL' ? new Date(Date.now() + trialDays * 86_400_000) : null,
      });
      const { departments, designations } = await this.org.bootstrap(tx as never, company.id, today.getUTCFullYear());
      await this.leave.bootstrap(tx as never, company.id);
      await this.compensation.bootstrap(tx as never, company.id);
      return { company, departments, designations };
    });

    try {
      const mgmtDept = setup.departments.find((d) => d.code === 'MGT') ?? setup.departments[0];
      const ceoDesignation = setup.designations.find((d) => d.name === 'Chief Executive Officer') ?? setup.designations[0];
      const { employee, account } = await this.employees.create(
        {
          firstName: input.admin.firstName, lastName: input.admin.lastName, email: adminEmail, mobile: input.admin.mobile,
          departmentId: mgmtDept.id, designationId: ceoDesignation.id, joinedOn: today.toISOString().slice(0, 10), role: 'CEO',
        },
        setup.company.id,
      );
      await this.audit.record({
        companyId: null, action: 'company.registered', entity: 'Company', entityId: setup.company.id,
        summary: `${setup.company.name} registered on ${plan.name} (${input.activation}); CEO ${adminEmail}`,
      });
      return {
        company: setup.company,
        admin: { employeeId: employee.id, employeeCode: employee.code, email: account.email, tempPassword: account.tempPassword },
      };
    } catch (err) {
      this.logger.error(`Admin creation failed for ${setup.company.name}; rolling back company: ${(err as Error).message}`);
      await this.prisma.unscoped.company.delete({ where: { id: setup.company.id } });
      throw err;
    }
  }

  // ── Leadership logins (Super Admin) ──────────────────────
  // The Super Admin creates only the CEO. The CEO creates the CFO, COO, CTO and CIO; the COO
  // creates HR Managers (see CREATES_LOGINS_FOR). The list below is read-only for the rest.

  async leadershipLogins(companyId: string) {
    await this.platform.company(companyId);
    return this.prisma.unscoped.user.findMany({
      where: { companyId, role: { in: [...LEADERSHIP_ROLES] } },
      select: {
        id: true, email: true, role: true, isActive: true, lastLoginAt: true, mustChangePassword: true, createdAt: true,
        employee: { select: { id: true, code: true, firstName: true, lastName: true, status: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Adds a CEO login to an existing company (e.g. a replacement CEO). */
  async addCeoLogin(companyId: string, input: CeoLoginInput) {
    const company = await this.platform.company(companyId);
    const db = this.prisma.unscoped;
    const department =
      (await db.department.findFirst({ where: { companyId, code: 'MGT' } })) ??
      (await db.department.findFirst({ where: { companyId }, orderBy: { name: 'asc' } }));
    const designation =
      (await db.designation.findFirst({ where: { companyId, name: 'Chief Executive Officer' } })) ??
      (await db.designation.create({ data: { companyId, name: 'Chief Executive Officer' } }));
    if (!department) throw new BadRequestException('This company has no departments set up yet');

    const email = input.email.trim().toLowerCase();
    const { employee, account } = await this.employees.create(
      {
        firstName: input.firstName.trim(), lastName: input.lastName.trim(), email, mobile: input.mobile.trim(),
        departmentId: department.id, designationId: designation.id, joinedOn: todayIn(company.timezone).toISOString().slice(0, 10), role: 'CEO',
      },
      companyId,
    );
    await this.audit.record({
      companyId, action: 'ceo.login_created', entity: 'User', entityId: account.userId,
      summary: `Super Admin created a CEO login for ${fullName(input)} (${email})`,
    });
    return { employeeId: employee.id, employeeCode: employee.code, role: 'CEO', email: account.email, tempPassword: account.tempPassword };
  }

  async resetCeoPassword(companyId: string, userId: string) {
    const user = await this.prisma.unscoped.user.findFirst({ where: { id: userId, companyId }, select: { role: true, employeeId: true } });
    if (!user || !user.employeeId) throw new NotFoundException('Login not found');
    if (user.role !== 'CEO') throw new BadRequestException('The Super Admin resets only CEO passwords — the person who created this login can reset it');
    const account = orNotFound(await this.identity.resetToTempPassword(user.employeeId), 'Login');
    await this.audit.record({
      companyId, action: 'ceo.password_reset', entity: 'User', entityId: userId,
      summary: `Super Admin issued a temporary password for ${account.email}`,
    });
    return { email: account.email, tempPassword: account.tempPassword };
  }
}
