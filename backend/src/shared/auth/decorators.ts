import { SetMetadata } from '@nestjs/common';
import type { Permission } from './permissions';
import type { PlanModule } from './modules';

export const IS_PUBLIC = 'auth:public';
export const TEMP_PASSWORD_OK = 'auth:temp-password-ok';
export const PERMISSIONS = 'auth:permissions';
export const PLAN_MODULE = 'auth:plan-module';

/** Route is reachable without a token. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Route still works while the caller is signed in with a temporary password. */
export const AllowTempPassword = () => SetMetadata(TEMP_PASSWORD_OK, true);

/** Caller needs at least ONE of the listed permissions. */
export const RequireAny = (...permissions: Permission[]) => SetMetadata(PERMISSIONS, permissions);

/** Route belongs to a plan-gated module; the caller's company plan must include it. */
export const PlanFeature = (module: PlanModule) => SetMetadata(PLAN_MODULE, module);
