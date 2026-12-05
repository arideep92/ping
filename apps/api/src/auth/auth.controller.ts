import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  AUTH_CONSTANTS,
  type ApiSuccessResponse,
  type LoginResult,
  type LogoutResult,
  type MeResult,
  type PasswordResetConfirmResult,
  type PasswordResetRequestResult,
  type RegisterResult,
  type SendOtpResult,
  type UpdateProfileResult,
  type VerifyEmailResult,
} from '@ping/shared';
import {
  confirmPasswordResetSchema,
  loginSchema,
  registerSchema,
  requestPasswordResetSchema,
  sendOtpSchema,
  updateProfileSchema,
  verifyEmailSchema,
  type ConfirmPasswordResetInput,
  type LoginInput,
  type RegisterInput,
  type RequestPasswordResetInput,
  type SendOtpInput,
  type UpdateProfileInput,
  type VerifyEmailInput,
} from '@ping/validation';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { loadAppConfig } from '../config/env';
import { AuthGuard, extractSessionToken } from './auth.guard';
import { AuthService, type RequestMeta } from './auth.service';
import type { AuthenticatedContext } from './auth.types';
import { CurrentAuth } from './current-auth.decorator';

@Controller('auth')
export class AuthController {
  private readonly config = loadAppConfig();

  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('register')
  @UseGuards(RateLimitGuard)
  @RateLimit({ keyPrefix: 'auth:register', limit: 10, windowSeconds: 60 })
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
  ): Promise<ApiSuccessResponse<RegisterResult>> {
    const data = await this.authService.register(body);
    return { success: true, data };
  }

  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  async sendOtp(
    @Body(new ZodValidationPipe(sendOtpSchema)) body: SendOtpInput,
  ): Promise<ApiSuccessResponse<SendOtpResult>> {
    const data = await this.authService.sendOtp(body);
    return { success: true, data };
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body(new ZodValidationPipe(verifyEmailSchema)) body: VerifyEmailInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<VerifyEmailResult>> {
    const result = await this.authService.verifyEmail(body, this.extractMeta(req));
    const isMobile = this.isMobileClient(body.clientType, req);

    if (!isMobile) {
      this.setSessionCookie(res, result.rawToken, result.expiresAt);
    }

    return {
      success: true,
      data: {
        verified: true,
        user: result.user,
        expiresAt: result.expiresAt.toISOString(),
        ...(isMobile ? { sessionToken: result.rawToken } : {}),
        message: 'Email verified successfully.',
      },
    };
  }

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit({ keyPrefix: 'auth:login', limit: 15, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<LoginResult>> {
    const result = await this.authService.login(body, this.extractMeta(req));
    const isMobile = this.isMobileClient(body.clientType, req);

    if (!isMobile) {
      this.setSessionCookie(res, result.rawToken, result.expiresAt);
    }

    return {
      success: true,
      data: {
        user: result.user,
        expiresAt: result.expiresAt.toISOString(),
        ...(isMobile ? { sessionToken: result.rawToken } : {}),
      },
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<LogoutResult>> {
    const rawToken = extractSessionToken(req);
    const data = await this.authService.logout(rawToken);
    this.clearSessionCookie(res);
    return { success: true, data };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@CurrentAuth() auth: AuthenticatedContext): Promise<ApiSuccessResponse<MeResult>> {
    return {
      success: true,
      data: {
        user: auth.user,
      },
    };
  }

  @Patch('profile')
  @UseGuards(AuthGuard)
  async updateProfile(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ): Promise<ApiSuccessResponse<UpdateProfileResult>> {
    const data = await this.authService.updateProfile(auth.user.id, body);
    return { success: true, data };
  }

  @Post('password-reset/request')
  @UseGuards(RateLimitGuard)
  @RateLimit({ keyPrefix: 'auth:pw-reset-req', limit: 5, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(
    @Body(new ZodValidationPipe(requestPasswordResetSchema)) body: RequestPasswordResetInput,
  ): Promise<ApiSuccessResponse<PasswordResetRequestResult>> {
    const data = await this.authService.requestPasswordReset(body);
    return { success: true, data };
  }

  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmPasswordReset(
    @Body(new ZodValidationPipe(confirmPasswordResetSchema)) body: ConfirmPasswordResetInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiSuccessResponse<PasswordResetConfirmResult>> {
    const data = await this.authService.confirmPasswordReset(body);
    this.clearSessionCookie(res);
    return { success: true, data };
  }

  private extractMeta(req: Request): RequestMeta {
    const userAgentHeader = req.headers['user-agent'];
    return {
      ipAddress: req.ip || req.socket.remoteAddress,
      userAgent: typeof userAgentHeader === 'string' ? userAgentHeader.slice(0, 512) : undefined,
    };
  }

  private isMobileClient(bodyClientType: string | undefined, req: Request): boolean {
    if (bodyClientType === 'mobile') {
      return true;
    }
    return req.headers['x-ping-client'] === 'mobile';
  }

  private setSessionCookie(res: Response, rawToken: string, expiresAt: Date): void {
    res.cookie(AUTH_CONSTANTS.SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: '/',
      expires: expiresAt,
    });
  }

  private clearSessionCookie(res: Response): void {
    res.clearCookie(AUTH_CONSTANTS.SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: '/',
    });
  }
}
