import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { parse } from 'csv-parse/sync';
import { canCreateLogin, COMPANY_ROLES, CREATES_LOGINS_FOR, PrismaService, RequestContext } from '../../../shared';
import { fieldErrors } from '../../../shared/http/validation';
import { CreateEmployeeDto } from '../api/employees.dto';
import { EmployeesService, type EmployeeInput } from './employees.service';

const REQUIRED = ['firstName', 'lastName', 'email', 'mobile', 'department', 'designation', 'joinedOn'] as const;
export const IMPORT_TEMPLATE = 'firstName,lastName,email,mobile,department,designation,joinedOn,monthlyGross,role,managerEmail\r\n';

export interface ImportRowResult {
  row: number;
  email: string;
  ok: boolean;
  code?: string;
  tempPassword?: string;
  error?: string;
}

/**
 * Bulk onboarding from CSV. Each row is created independently so one bad row does not
 * block the rest; the response reports per-row outcomes (and one-time passwords).
 */
@Injectable()
export class EmployeeImportService {
  constructor(private readonly prisma: PrismaService, private readonly ctx: RequestContext, private readonly employees: EmployeesService) {}

  async import(buffer: Buffer): Promise<{ created: number; failed: number; results: ImportRowResult[] }> {
    let records: Record<string, string>[];
    try {
      records = parse(buffer, { columns: true, skip_empty_lines: true, trim: true, bom: true });
    } catch (err) {
      throw new BadRequestException(`Could not read the CSV: ${(err as Error).message}`);
    }
    if (!records.length) throw new BadRequestException('The CSV has no rows');
    if (records.length > 500) throw new BadRequestException('Import at most 500 rows at a time');
    const missing = REQUIRED.filter((c) => !(c in records[0]));
    if (missing.length) throw new BadRequestException(`Missing columns: ${missing.join(', ')}`);

    const [departments, designations] = await Promise.all([
      this.prisma.db.department.findMany({ where: { isActive: true } }),
      this.prisma.db.designation.findMany({ where: { isActive: true } }),
    ]);
    const deptByName = new Map(departments.map((d) => [d.name.toLowerCase(), d.id]));
    const desigByName = new Map(designations.map((d) => [d.name.toLowerCase(), d.id]));

    // Every manager named in the file is looked up at once, not once per row.
    const managerEmails = [...new Set(records.flatMap((r) => (r.managerEmail ? [r.managerEmail.toLowerCase()] : [])))];
    const managers = managerEmails.length
      ? await this.prisma.db.employee.findMany({ where: { email: { in: managerEmails }, status: 'ACTIVE' }, select: { id: true, email: true } })
      : [];
    const managerByEmail = new Map(managers.map((m) => [m.email.toLowerCase(), m.id]));

    const results: ImportRowResult[] = [];
    for (const [i, r] of records.entries()) {
      const row = i + 2; // header is row 1
      try {
        const blank = REQUIRED.find((c) => !r[c]);
        if (blank) throw new Error(`${blank} is required`);
        const departmentId = deptByName.get(r.department.toLowerCase());
        if (!departmentId) throw new Error(`Unknown department "${r.department}"`);
        const designationId = desigByName.get(r.designation.toLowerCase());
        if (!designationId) throw new Error(`Unknown designation "${r.designation}"`);
        const role = (r.role || 'EMPLOYEE').toUpperCase();
        const allowed = CREATES_LOGINS_FOR[this.ctx.actor.role] ?? [];
        if (!(COMPANY_ROLES as string[]).includes(role) || !canCreateLogin(this.ctx.actor.role, role as EmployeeInput['role'])) {
          throw new Error(`Role "${r.role}" not allowed — use one of ${allowed.join(', ')}`);
        }
        const monthlyGross = r.monthlyGross ? Number(r.monthlyGross) : undefined;
        let managerId: string | undefined;
        if (r.managerEmail) {
          managerId = managerByEmail.get(r.managerEmail.toLowerCase());
          if (!managerId) throw new Error(`Manager ${r.managerEmail} not found`);
        }
        const input: EmployeeInput = {
          firstName: r.firstName, lastName: r.lastName, email: r.email, mobile: r.mobile, departmentId, designationId,
          joinedOn: r.joinedOn, role: role as EmployeeInput['role'], monthlyGross, managerId,
        };
        // The same checks as the Add employee form (e-mail, mobile, dates, salary…).
        const problems = Object.values(fieldErrors(validateSync(plainToInstance(CreateEmployeeDto, input))));
        if (problems.length) throw new Error(problems.join('. '));
        const { employee, account } = await this.employees.create(input, this.ctx.companyId);
        // A later row may report to the person just added.
        managerByEmail.set(r.email.toLowerCase(), employee.id);
        results.push({ row, email: r.email, ok: true, code: employee.code, tempPassword: account.tempPassword });
      } catch (err) {
        results.push({ row, email: r.email ?? '', ok: false, error: (err as Error).message });
      }
    }
    const created = results.filter((r) => r.ok).length;
    return { created, failed: results.length - created, results };
  }
}
