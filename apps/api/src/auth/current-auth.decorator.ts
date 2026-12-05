import { createParamDecorator, ExecutionContext, HttpStatus } from '@nestjs/common';
import { ApiErrorCode } from '@ping/shared';
import { AppException } from '../common/errors/app-exception';
import type { AuthenticatedContext, AuthenticatedRequest } from './auth.types';

export const CurrentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedContext => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new AppException({
        code: ApiErrorCode.UNAUTHORIZED,
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Authentication required',
      });
    }
    return request.auth;
  },
);
