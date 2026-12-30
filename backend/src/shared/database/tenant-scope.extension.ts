import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';

/**
 * Models owned by a company. Every query against them is automatically constrained to
 * the caller's company, so tenant isolation does not depend on each service remembering
 * to add `companyId` to its `where` clause.
 */
export const TENANT_MODELS = new Set<string>([
  'Department', 'Designation', 'Holiday',
  'Employee', 'SalaryStructure', 'EmployeeDocument', 'TaxDeclaration',
  'AttendanceRecord', 'RegularizationRequest',
  'LeaveType', 'LeaveBalance', 'LeaveRequest',
  'PayrollConfig', 'PayrollRun', 'Payslip', 'ExpenseClaim',
  'Project', 'ProjectMember', 'Task', 'TaskComment',
  'Ticket', 'TicketActivity',
  'Announcement', 'Meeting', 'MeetingParticipant',
]);

const WHERE_OPS = new Set([
  'findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany',
  'count', 'aggregate', 'groupBy', 'update', 'updateMany', 'updateManyAndReturn',
  'delete', 'deleteMany', 'upsert',
]);
const CREATE_OPS = new Set(['create', 'createMany', 'createManyAndReturn']);

function stampCompany(data: unknown, companyId: string): unknown {
  if (Array.isArray(data)) return data.map((d) => stampCompany(d, companyId));
  if (data && typeof data === 'object') {
    const row = data as Record<string, unknown>;
    if (row.companyId && row.companyId !== companyId) {
      throw new ForbiddenException('Cross-tenant write rejected');
    }
    return { ...row, companyId };
  }
  return data;
}

/**
 * @param getCompanyId resolves the tenant of the current request (null outside a tenant
 *   request — e.g. Super Admin calls, seeds and background jobs, which scope explicitly).
 */
export function tenantScopeExtension(getCompanyId: () => string | null) {
  return Prisma.defineExtension({
    name: 'tenant-scope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const companyId = getCompanyId();
          if (!companyId || !model || !TENANT_MODELS.has(model)) return query(args);

          const a = (args ?? {}) as Record<string, any>;
          if (WHERE_OPS.has(operation)) {
            a.where = { ...(a.where ?? {}), companyId };
          }
          if (operation === 'upsert') {
            a.create = stampCompany(a.create, companyId);
          }
          if (CREATE_OPS.has(operation)) {
            a.data = stampCompany(a.data, companyId);
          }
          return query(a);
        },
      },
    },
  });
}
