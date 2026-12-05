import { HttpException, HttpStatus } from '@nestjs/common';
import { ApiErrorCode, type ApiErrorDetail } from '@ping/shared';

export interface AppExceptionOptions {
  code: ApiErrorCode;
  statusCode: HttpStatus;
  message: string;
  details?: ApiErrorDetail[];
  retryAfterSeconds?: number;
}

export class AppException extends HttpException {
  readonly code: ApiErrorCode;
  readonly details?: ApiErrorDetail[];
  readonly retryAfterSeconds?: number;

  constructor(options: AppExceptionOptions) {
    super(options.message, options.statusCode);
    this.code = options.code;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}
