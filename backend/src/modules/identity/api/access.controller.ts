import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Role } from '../../../generated/prisma/client';
import { NAV, P, RequireAny, ROLE_LABELS, ROLE_PERMISSIONS } from '../../../shared';

/** Read-only view of the role → permission matrix (rendered on the Roles & Permissions page). */
@ApiTags('Access control')
@ApiBearerAuth()
@Controller('access')
export class AccessController {
  @Get('roles')
  @RequireAny(P.PlatformCompanies)
  roles() {
    return (Object.keys(ROLE_PERMISSIONS) as Role[])
      .map((role) => ({
        role,
        ...ROLE_LABELS[role],
        permissions: ROLE_PERMISSIONS[role],
        screens: Object.entries(NAV)
          .filter(([, e]) => e.anyOf.length === 0 || e.anyOf.some((p) => ROLE_PERMISSIONS[role].includes(p)))
          .map(([k]) => k),
      }))
      .sort((a, b) => a.rank - b.rank);
  }

  @Get('catalog')
  @RequireAny(P.PlatformCompanies)
  catalog() {
    return Object.values(P);
  }
}
