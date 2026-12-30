import { DomainError } from '../errors/domain-error';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client';

/**
 * Normalises every error into `{ statusCode, message, error }`. Prisma's known errors are
 * mapped to meaningful HTTP codes; anything unexpected becomes a 500 without leaking internals.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Something went wrong. Please try again.';
    /** Optional machine-readable reason (e.g. PROJECT_PIN_REQUIRED) for the UI to react to */
    let code: string | undefined;
    /** Which form fields failed, so the UI can mark them */
    let fields: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      message = typeof body === 'string' ? body : ((body as { message?: string | string[] }).message ?? exception.message);
      if (typeof body === 'object' && typeof (body as { code?: unknown }).code === 'string') code = (body as { code: string }).code;
      if (typeof body === 'object') fields = (body as { fields?: unknown }).fields;
      // The parser's own wording says how the server reads requests; the caller only needs to know it failed.
      if (status === HttpStatus.BAD_REQUEST && typeof message === 'string' && /\bJSON\b/.test(message)) message = 'The request could not be read.';
    } else if (exception instanceof DomainError) {
      status = HttpStatus.BAD_REQUEST;
      message = exception.message;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        const target = (exception.meta?.target as string[] | undefined)?.join(', ');
        message = target ? `A record with this ${target} already exists` : 'This record already exists';
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'Record not found';
      } else if (exception.code === 'P2003') {
        status = HttpStatus.CONFLICT;
        message = 'This record is referenced by other data and cannot be changed';
      } else {
        this.logger.error(exception.message, exception.stack);
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    res.status(status).json({ statusCode: status, message, error: HttpStatus[status] ?? 'Error', ...(code ? { code } : {}), ...(fields ? { fields } : {}) });
  }
}
