import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { P, PageQuery, RequestContext, RequireAny } from '../../../shared';
import { AuditService } from '../application/audit.service';

class AuditQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(60) entity?: string;
}

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService, private readonly ctx: RequestContext) {}

  /** Company users see their company's trail; the Super Admin sees platform-level events. */
  @Get()
  @RequireAny(P.AuditView, P.PlatformAudit)
  list(@Query() q: AuditQuery) {
    const actor = this.ctx.actor;
    return this.audit.list({ ...q, companyId: actor.companyId ?? null });
  }
}
