import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@ping/database';
import { ApiErrorCode, type ApiErrorResponse } from '@ping/shared';
import type { Request, Response } from 'express';
import { AppException } from '../errors/app-exception';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = ApiErrorCode.INTERNAL_ERROR;
    let message = 'An unexpected error occurred';
    let details: ApiErrorResponse['error']['details'];
    let retryAfterSeconds: number | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
      retryAfterSeconds = exception.retryAfterSeconds;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        const target = Array.isArray(exception.meta?.['target'])
          ? (exception.meta?.['target'] as string[])
          : [];
        if (target.includes('email')) {
          code = ApiErrorCode.EMAIL_TAKEN;
          message = 'An account with this email already exists';
        } else if (target.includes('username')) {
          code = ApiErrorCode.USERNAME_TAKEN;
          message = 'This username is already taken';
        } else {
          code = ApiErrorCode.VALIDATION_ERROR;
          message = 'A unique constraint was violated';
        }
      }
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      if (status === HttpStatus.NOT_FOUND) {
        code = ApiErrorCode.NOT_FOUND;
        message = 'Resource not found';
      } else if (status === HttpStatus.UNAUTHORIZED) {
        code = ApiErrorCode.UNAUTHORIZED;
        message = 'Authentication required';
      } else if (status === HttpStatus.FORBIDDEN) {
        code = ApiErrorCode.FORBIDDEN;
        message = exception.message || 'Forbidden';
      } else if (status === HttpStatus.BAD_REQUEST) {
        code = ApiErrorCode.VALIDATION_ERROR;
        message = exception.message;
      } else {
        message = exception.message;
      }
    } else {
      const errorMessage = exception instanceof Error ? exception.message : String(exception);
      this.logger.error(`Unhandled exception on ${request.method} ${request.url}: ${errorMessage}`);
    }

    if (retryAfterSeconds !== undefined) {
      response.setHeader('Retry-After', String(retryAfterSeconds));
    }

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      },
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(status).json(body);
  }
}
