import type { Prisma, Role } from '../../../generated/prisma/client';
import { SEES_ALL_ANNOUNCEMENTS } from '../../../shared/auth/permissions';

/** Company-wide posts, those for the reader's department and their own; HR, CEO, CFO and COO see everything. */
export function announcementAudience(reader: { role: Role; userId: string; employeeId: string | null }): Prisma.AnnouncementWhereInput {
  if (SEES_ALL_ANNOUNCEMENTS.includes(reader.role)) return {};
  return {
    OR: [
      { departmentId: null },
      { authorUserId: reader.userId },
      ...(reader.employeeId ? [{ department: { employees: { some: { id: reader.employeeId } } } }] : []),
    ],
  };
}

export const notExpired = (now = new Date()): Prisma.AnnouncementWhereInput => ({ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] });
