import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccessStateService } from './auth/access-state.service';
import { CompanyDirectory } from './auth/company-directory.service';
import { MailService } from './mail/mail.service';
import { SequenceService } from './sequences/sequence.service';
import { StorageService } from './storage/storage.service';
import { MetricsService } from './metrics/metrics.service';

/** Cross-cutting infrastructure available to every module (the "shared kernel"). */
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      global: true,
      useFactory: () => ({
        secret: process.env.JWT_ACCESS_SECRET,
        signOptions: { expiresIn: (process.env.JWT_ACCESS_TTL ?? '15m') as any, algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  providers: [AccessStateService, CompanyDirectory, MailService, SequenceService, StorageService, MetricsService],
  exports: [AccessStateService, CompanyDirectory, MailService, SequenceService, StorageService, MetricsService],
})
export class SharedModule {}
