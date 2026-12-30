import { BadRequestException, Injectable } from '@nestjs/common';
import { fullName, orNotFound, PrismaService } from '../../../shared';

const PERSON = { id: true, code: true, firstName: true, lastName: true, email: true, managerId: true, departmentId: true } as const;

/** Public read API of the employees module for other modules. All methods take an explicit companyId. */
@Injectable()
export class EmployeesFacade {
  constructor(private readonly prisma: PrismaService) {}

  async get(companyId: string, id: string) {
    const e = await this.prisma.unscoped.employee.findFirst({
      where: { id, companyId },
      select: { ...PERSON, status: true, joinedOn: true, exitedOn: true, department: { select: { name: true } }, designation: { select: { name: true } } },
    });
    return orNotFound(e, 'Employee');
  }

  /** Throws unless every id is an employee of the company who has not exited. */
  async assertActive(companyId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const found = await this.prisma.unscoped.employee.count({ where: { companyId, id: { in: unique }, status: { not: 'EXITED' } } });
    if (found !== unique.length) throw new BadRequestException('One or more selected employees do not exist or have left the company');
  }

  managerOf(companyId: string, employeeId: string) {
    return this.prisma.unscoped.employee
      .findFirst({ where: { id: employeeId, companyId }, select: { managerId: true } })
      .then((e) => e?.managerId ?? null);
  }

  /** Direct and indirect reports of a manager. The database walks the whole tree in one query. */
  async reportIds(companyId: string, managerId: string): Promise<string[]> {
    const rows = await this.prisma.unscoped.$queryRaw<Array<{ id: string }>>`
      WITH RECURSIVE team AS (
        SELECT id FROM "Employee" WHERE "companyId" = ${companyId} AND "managerId" = ${managerId} AND status <> 'EXITED'
        UNION
        SELECT e.id FROM "Employee" e JOIN team t ON e."managerId" = t.id WHERE e."companyId" = ${companyId} AND e.status <> 'EXITED'
      )
      SELECT id FROM team`;
    return rows.map((r) => r.id);
  }

  /** Everyone above an employee, nearest manager first. */
  async managerChain(companyId: string, employeeId: string): Promise<string[]> {
    const rows = await this.prisma.unscoped.$queryRaw<Array<{ managerId: string }>>`
      WITH RECURSIVE chain AS (
        SELECT "managerId", 1 AS depth, ARRAY[id] AS seen FROM "Employee" WHERE id = ${employeeId} AND "companyId" = ${companyId}
        UNION ALL
        SELECT e."managerId", c.depth + 1, c.seen || e.id FROM "Employee" e JOIN chain c ON e.id = c."managerId"
        WHERE e."companyId" = ${companyId} AND NOT e.id = ANY(c.seen)
      )
      SELECT "managerId" FROM chain WHERE "managerId" IS NOT NULL ORDER BY depth`;
    return rows.map((r) => r.managerId);
  }

  /** Employees on the payroll for a period: joined before it ends and not exited before it starts. */
  payrollRoster(companyId: string, periodStart: Date, periodEnd: Date) {
    return this.prisma.unscoped.employee.findMany({
      where: {
        companyId,
        joinedOn: { lte: periodEnd },
        OR: [{ exitedOn: null }, { exitedOn: { gte: periodStart } }],
        status: { in: ['ACTIVE', 'EXITED'] },
      },
      select: { ...PERSON, joinedOn: true, exitedOn: true, gender: true, taxRegime: true, pan: true, uan: true, bankName: true, bankAccount: true, ifsc: true, department: { select: { name: true } }, designation: { select: { name: true } } },
      orderBy: { code: 'asc' },
    });
  }

  activeIds(companyId: string, departmentId?: string) {
    return this.prisma.unscoped.employee
      .findMany({ where: { companyId, status: 'ACTIVE', ...(departmentId ? { departmentId } : {}) }, select: { id: true } })
      .then((rows) => rows.map((r) => r.id));
  }

  async names(companyId: string, ids: string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.unscoped.employee.findMany({ where: { companyId, id: { in: ids } }, select: { id: true, firstName: true, lastName: true } });
    return new Map(rows.map((r) => [r.id, fullName(r)]));
  }

  async taxRegime(companyId: string, employeeId: string) {
    const e = await this.prisma.unscoped.employee.findFirst({ where: { id: employeeId, companyId }, select: { taxRegime: true } });
    return orNotFound(e, 'Employee').taxRegime;
  }

  async setTaxRegime(companyId: string, employeeId: string, taxRegime: 'OLD' | 'NEW') {
    await this.prisma.unscoped.employee.updateMany({ where: { id: employeeId, companyId }, data: { taxRegime } });
  }
}
