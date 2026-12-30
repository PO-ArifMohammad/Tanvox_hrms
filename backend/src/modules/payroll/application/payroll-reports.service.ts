import { Injectable } from '@nestjs/common';
import { PrismaService, RequestContext } from '../../../shared';
import { MONTHS } from './payroll-run.service';

/** Management analytics computed from actual payroll runs (no hard-coded figures). */
@Injectable()
export class PayrollReportsService {
  constructor(private readonly prisma: PrismaService, private readonly ctx: RequestContext) {}

  async summary() {
    const runs = await this.prisma.db.payrollRun.findMany({
      where: { status: { in: ['PROCESSED', 'APPROVED', 'DISBURSED'] } },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      take: 24,
    });
    const latest = runs.find((r) => r.status === 'DISBURSED') ?? runs[0] ?? null;
    const last12 = runs.slice(0, 12);
    const prev12 = runs.slice(12, 24);
    const sumGross = (rs: typeof runs) => rs.reduce((s, r) => s + r.totalGross, 0);
    // Year-over-year only when a full comparable window exists.
    const yoyGrowth = prev12.length === last12.length && last12.length > 0 && sumGross(prev12) > 0
      ? Math.round(((sumGross(last12) - sumGross(prev12)) / sumGross(prev12)) * 1000) / 10
      : null;
    // Month-over-month against the previous run.
    const momGrowth = runs.length >= 2 && runs[1].totalGross > 0 ? Math.round(((runs[0].totalGross - runs[1].totalGross) / runs[1].totalGross) * 1000) / 10 : null;

    let departmentCost: Array<{ department: string; gross: number; employerCost: number; headcount: number }> = [];
    let statutory = { pfEmployee: 0, pfEmployer: 0, esiEmployee: 0, esiEmployer: 0, professionalTax: 0, tds: 0 };
    if (latest) {
      const slips = await this.prisma.db.payslip.findMany({
        where: { runId: latest.id },
        select: { gross: true, pfEmployee: true, pfEmployer: true, esiEmployee: true, esiEmployer: true, professionalTax: true, tds: true, employee: { select: { department: { select: { name: true } } } } },
      });
      const byDept = new Map<string, { gross: number; employerCost: number; headcount: number }>();
      for (const s of slips) {
        const k = s.employee.department.name;
        const d = byDept.get(k) ?? { gross: 0, employerCost: 0, headcount: 0 };
        d.gross += s.gross;
        d.employerCost += s.gross + s.pfEmployer + s.esiEmployer;
        d.headcount += 1;
        byDept.set(k, d);
        statutory = {
          pfEmployee: statutory.pfEmployee + s.pfEmployee, pfEmployer: statutory.pfEmployer + s.pfEmployer,
          esiEmployee: statutory.esiEmployee + s.esiEmployee, esiEmployer: statutory.esiEmployer + s.esiEmployer,
          professionalTax: statutory.professionalTax + s.professionalTax, tds: statutory.tds + s.tds,
        };
      }
      departmentCost = [...byDept.entries()].map(([department, v]) => ({ department, ...v })).sort((a, b) => b.gross - a.gross);
    }

    const salaryRun = await this.prisma.db.salaryStructure.findMany({
      where: { employee: { status: 'ACTIVE' } },
      orderBy: { effectiveFrom: 'desc' },
      distinct: ['employeeId'],
      select: { monthlyGross: true },
    });

    return {
      latestRun: latest ? { ...latest, label: `${MONTHS[latest.month - 1]} ${latest.year}` } : null,
      trend: [...last12].reverse().map((r) => ({
        label: `${MONTHS[r.month - 1].slice(0, 3)} ${String(r.year).slice(2)}`, year: r.year, month: r.month,
        gross: r.totalGross, net: r.totalNet, deductions: r.totalDeductions, employerCost: r.totalEmployerCost, employees: r.employeesCount, status: r.status,
      })),
      yoyGrowth,
      momGrowth,
      monthlyCtcCommitment: salaryRun.reduce((s, r) => s + r.monthlyGross, 0),
      departmentCost,
      statutory,
    };
  }
}
