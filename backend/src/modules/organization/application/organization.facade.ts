import { BadRequestException, Injectable } from '@nestjs/common';
import { dateOnly, PrismaService, TtlCache, type Tx } from '../../../shared';
import { PlatformFacade } from '../../platform';
import { DEFAULT_DEPARTMENTS, DEFAULT_DESIGNATIONS, nationalHolidays } from '../domain/defaults';
import { WorkCalendar } from '../domain/work-calendar';

/** Public API of the organization module. */
@Injectable()
export class OrganizationFacade {
  /** A company's holidays change a few times a year but are read on every attendance and leave request. */
  private readonly holidays = new TtlCache<Array<{ date: Date; name: string; optional: boolean }>>(5 * 60_000);

  constructor(private readonly prisma: PrismaService, private readonly platform: PlatformFacade) {}

  async calendar(companyId: string, from: Date, to: Date): Promise<WorkCalendar> {
    const [policy, holidays] = await Promise.all([
      this.platform.policy(companyId),
      this.holidays.get(companyId, () => this.prisma.unscoped.holiday.findMany({ where: { companyId }, select: { date: true, name: true, optional: true } })),
    ]);
    return new WorkCalendar(policy.weeklyOffs, holidays.filter((h) => h.date >= from && h.date <= to));
  }

  /** Call after adding or removing a holiday. */
  holidaysChanged(companyId: string) {
    this.holidays.delete(companyId);
  }

  policy(companyId: string) {
    return this.platform.policy(companyId);
  }

  async assertDepartment(companyId: string, departmentId: string) {
    const d = await this.prisma.unscoped.department.findFirst({ where: { id: departmentId, companyId, isActive: true } });
    if (!d) throw new BadRequestException('Department not found');
    return d;
  }

  async assertDesignation(companyId: string, designationId: string) {
    const d = await this.prisma.unscoped.designation.findFirst({ where: { id: designationId, companyId, isActive: true } });
    if (!d) throw new BadRequestException('Designation not found');
    return d;
  }

  /** Seeds departments, designations and fixed national holidays for a new company. */
  async bootstrap(tx: Tx, companyId: string, year: number) {
    const client = tx as unknown as PrismaService['unscoped'];
    await client.department.createMany({ data: DEFAULT_DEPARTMENTS.map((d) => ({ ...d, companyId })) });
    await client.designation.createMany({ data: DEFAULT_DESIGNATIONS.map((name) => ({ name, companyId })) });
    await client.holiday.createMany({
      data: [year, year + 1].flatMap((y) => nationalHolidays(y)).map((h) => ({ companyId, name: h.name, date: dateOnly(h.date) })),
      skipDuplicates: true,
    });
    return {
      departments: await client.department.findMany({ where: { companyId } }),
      designations: await client.designation.findMany({ where: { companyId } }),
    };
  }
}
