import { HttpStatus, Injectable, type PipeTransform } from '@nestjs/common';
import { ApiErrorCode } from '@ping/shared';
import type { ZodSchema } from 'zod';
import { AppException } from '../errors/app-exception';

@Injectable()
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : undefined,
        message: issue.message,
      }));
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: details[0]?.message ?? 'Invalid request payload',
        details,
      });
    }
    return parsed.data;
  }
}
