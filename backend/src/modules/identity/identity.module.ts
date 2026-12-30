import { Module } from '@nestjs/common';
import { AccessController } from './api/access.controller';
import { AuthController } from './api/auth.controller';
import { AuthService } from './application/auth.service';
import { IdentityFacade } from './application/identity.facade';
import { TokenService } from './application/token.service';

@Module({
  controllers: [AuthController, AccessController],
  providers: [AuthService, TokenService, IdentityFacade],
  exports: [IdentityFacade],
})
export class IdentityModule {}
