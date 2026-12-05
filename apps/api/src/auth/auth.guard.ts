import { CanActivate, ExecutionContext, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AUTH_CONSTANTS, ApiErrorCode } from '@ping/shared';
import type { Request } from 'express';
import { AppException } from '../common/errors/app-exception';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';

export function extractSessionToken(request: Request): string | undefined {
  const authHeader = request.headers['authorization'];
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token.length > 0) {
      return token;
    }
  }

  const cookieToken = (request.cookies as Record<string, unknown> | undefined)?.[
    AUTH_CONSTANTS.SESSION_COOKIE_NAME
  ];
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  return undefined;
}

export async function resolveOptionalUserId(
  authService: AuthService,
  request: Request,
): Promise<string | undefined> {
  const token = extractSessionToken(request);
  if (!token) {
    return undefined;
  }
  const auth = await authService.validateSession(token);
  return auth?.user.id;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawToken = extractSessionToken(request);

    if (!rawToken) {
      throw new AppException({
        code: ApiErrorCode.UNAUTHORIZED,
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Authentication required',
      });
    }

    const authContext = await this.authService.validateSession(rawToken);
    if (!authContext) {
      throw new AppException({
        code: ApiErrorCode.UNAUTHORIZED,
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Session is invalid or has expired',
      });
    }

    request.auth = authContext;
    return true;
  }
}
