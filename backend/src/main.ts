import 'reflect-metadata';
import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { loadEnv } from './shared/config/env';
import { AllExceptionsFilter } from './shared/http/exception.filter';
import { appPipes } from './shared/http/validation';

/** Answers hold personal data, so browsers and proxies must not keep copies. */
function noStore(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });

  app.setGlobalPrefix('api');
  app.set('trust proxy', env.trustProxy);
  app.use(helmet());
  app.use(noStore);
  app.use(cookieParser());
  app.enableCors({ origin: env.corsOrigins, credentials: true });
  app.useGlobalPipes(...appPipes());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  if (env.apiDocs) {
    const config = new DocumentBuilder().setTitle('HRM Portal API').setVersion('1.0').addBearerAuth().build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  await app.listen(env.port, env.host);
  Logger.log(`API ready on http://${env.host}:${env.port}/api${env.apiDocs ? '  (docs: /api/docs)' : ''}`, 'Bootstrap');
}

void bootstrap();
