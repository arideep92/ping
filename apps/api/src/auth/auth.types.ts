import type { AuthUserDto } from '@ping/shared';
import type { Request } from 'express';

export interface AuthenticatedContext {
  user: AuthUserDto;
  sessionId: string;
  sessionExpiresAt: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthenticatedContext;
}
