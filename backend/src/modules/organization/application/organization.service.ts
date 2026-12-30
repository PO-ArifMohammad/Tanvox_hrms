import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { dateOnly, orNotFound, PrismaService, RequestContext } from '../../../shared';
import { AuditService } from '../../audit';
import { PlatformFacade } from '../../platform';
import { OrganizationFacade } from './organization.facade';

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContext,
    private readonly audit: AuditService,
    private readonly platform: PlatformFacade,
    private readonly facade: OrganizationFacade,
  ) {}

  // ── Company profile & work policy ─────────────────────────
  async company() {
    const c = await this.platform.company(this.ctx.companyId);
    return {
      id: c.id, code: c.code, name: c.name, legalName: c.legalName, email: c.email, phone: c.phone, address: c.address,
      state: c.state, gstin: c.gstin, pan: c.pan, tan: c.tan, pfRegNo: c.pfRegNo, esiRegNo: c.esiRegNo, status: c.status,
      timezone: c.timezone, workStart: c.workStart, workEnd: c.workEnd, lateGraceMinutes: c.lateGraceMinutes,
      halfDayMinutes: c.halfDayMinutes, fullDayMinutes: c.fullDayMinutes, weeklyOffs: c.weeklyOffs,
      fyStartMonth: c.fyStartMonth,
      plan: { name: c.plan.name, maxEmployees: c.plan.maxEmployees, modules: c.plan.modules },
      noSubscription: c.noSubscription,
    };
  }

  async updateCompany(data: Record<string, unknown>) {
    const before = await this.company();
    // Compare with what is stored, so changing only one of the two values is checked as well.
    const next = { ...before, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== null)) };
    if (next.workStart >= next.workEnd) throw new BadRequestException('Work start must be before work end');
    if (Number(next.halfDayMinutes) >= Number(next.fullDayMinutes)) throw new BadRequestException('Half-day minutes must be less than full-day minutes');
    await this.platform.updateCompanyProfile(this.ctx.companyId, data);
    await this.audit.record({ action: 'company.settings_updated', entity: 'Company', entityId: this.ctx.companyId, summary: 'Company settings updated', before, after: data });
    return this.company();
  }

  // ── Departments ───────────────────────────────────────────
  departments() {
    return this.prisma.db.department.findMany({
      orderBy: { name: 'asc' },
      include: { head: { select: { id: true, firstName: true, lastName: true } }, _count: { select: { employees: { where: { status: { not: 'EXITED' } } } } } },
    });
  }

  async createDepartment(input: { name: string; code: string; headId?: string }) {
    if (input.headId) await this.assertEmployee(input.headId);
    const dept = await this.prisma.db.department.create({ data: { companyId: this.ctx.companyId, name: input.name.trim(), code: input.code.toUpperCase(), headId: input.headId } });
    await this.audit.record({ action: 'department.created', entity: 'Department', entityId: dept.id, summary: `Department ${dept.name} created` });
    return dept;
  }

  async updateDepartment(id: string, input: { name?: string; code?: string; headId?: string | null; isActive?: boolean }) {
    await this.findDepartment(id);
    if (input.headId) await this.assertEmployee(input.headId);
    if (input.isActive === false) {
      const count = await this.prisma.db.employee.count({ where: { departmentId: id, status: { not: 'EXITED' } } });
      if (count) throw new ConflictException(`Move the ${count} employee(s) out of this department before deactivating it`);
    }
    const dept = await this.prisma.db.department.update({ where: { id }, data: { ...input, code: input.code?.toUpperCase() } });
    await this.audit.record({ action: 'department.updated', entity: 'Department', entityId: id, summary: `Department ${dept.name} updated`, after: input });
    return dept;
  }

  // ── Designations ──────────────────────────────────────────
  designations() {
    return this.prisma.db.designation.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { employees: true } } } });
  }

  async createDesignation(name: string) {
    return this.prisma.db.designation.create({ data: { companyId: this.ctx.companyId, name: name.trim() } });
  }

  async updateDesignation(id: string, input: { name?: string; isActive?: boolean }) {
    orNotFound(await this.prisma.db.designation.findUnique({ where: { id } }), 'Designation');
    return this.prisma.db.designation.update({ where: { id }, data: input });
  }

  // ── Holidays ──────────────────────────────────────────────
  holidays(year: number) {
    return this.prisma.db.holiday.findMany({
      where: { date: { gte: dateOnly(`${year}-01-01`), lte: dateOnly(`${year}-12-31`) } },
      orderBy: { date: 'asc' },
    });
  }

  async createHoliday(input: { date: string; name: string; optional?: boolean }) {
    const h = await this.prisma.db.holiday.create({ data: { companyId: this.ctx.companyId, date: dateOnly(input.date), name: input.name.trim(), optional: input.optional ?? false } });
    this.facade.holidaysChanged(this.ctx.companyId);
    await this.audit.record({ action: 'holiday.created', entity: 'Holiday', entityId: h.id, summary: `Holiday ${h.name} on ${input.date}` });
    return h;
  }

  async deleteHoliday(id: string) {
    const h = orNotFound(await this.prisma.db.holiday.findUnique({ where: { id } }), 'Holiday');
    await this.prisma.db.holiday.delete({ where: { id } });
    this.facade.holidaysChanged(this.ctx.companyId);
    await this.audit.record({ action: 'holiday.deleted', entity: 'Holiday', entityId: id, summary: `Holiday ${h.name} removed` });
  }

  private async findDepartment(id: string) {
    return orNotFound(await this.prisma.db.department.findUnique({ where: { id } }), 'Department');
  }

  private async assertEmployee(id: string) {
    const e = await this.prisma.db.employee.findUnique({ where: { id }, select: { id: true } });
    if (!e) throw new BadRequestException('Employee not found');
  }
}
