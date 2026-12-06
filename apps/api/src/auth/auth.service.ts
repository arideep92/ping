import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { OtpPurpose, SessionClientType as PrismaClientType, User } from '@ping/database';
import {
  AUTH_CONSTANTS,
  ApiErrorCode,
  type AuthUserDto,
  type LogoutResult,
  type PasswordResetConfirmResult,
  type PasswordResetRequestResult,
  type RegisterResult,
  type SendOtpResult,
  type SessionClientType,
  type UpdateProfileResult,
  normalizePhoneNumber,
} from '@ping/shared';
import type {
  ConfirmPasswordResetInput,
  LoginInput,
  RegisterInput,
  RequestPasswordResetInput,
  SendOtpInput,
  UpdateProfileInput,
  VerifyEmailInput,
} from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { loadAppConfig } from '../config/env';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedContext } from './auth.types';
import { CryptoService } from './crypto.service';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface SessionIssueResult {
  user: AuthUserDto;
  rawToken: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  private readonly config = loadAppConfig();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CryptoService) private readonly cryptoService: CryptoService,
    @Inject(EmailService) private readonly emailService: EmailService,
  ) {}

  toAuthUserDto(user: User): AuthUserDto {
    return {
      id: user.id,
      fullName: user.fullName,
      username: user.username,
      email: user.email,
      phoneNumber: user.phoneNumber,
      phoneCountryCode: user.phoneCountryCode,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
      phoneVerifiedAt: user.phoneVerifiedAt ? user.phoneVerifiedAt.toISOString() : null,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      avatarFileId: user.avatarFileId ?? null,
      coverImageUrl: user.coverImageUrl,
      coverImageFileId: user.coverImageFileId ?? null,
      followersCount: user.followersCount,
      followingCount: user.followingCount,
      postsCount: user.postsCount,
      profileCompleted: user.profileCompleted,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  async register(input: RegisterInput): Promise<RegisterResult> {
    const normalizedPhone = normalizePhoneNumber(input.countryCode, input.phoneNumber);
    if (!normalizedPhone) {
      throw new AppException({
        code: ApiErrorCode.INVALID_PHONE,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Enter a valid phone number for the selected country code',
        details: [{ field: 'phoneNumber', message: 'Invalid phone number' }],
      });
    }

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: input.email }, { username: input.username }],
      },
      select: { email: true, username: true },
    });

    if (existing) {
      if (existing.email === input.email) {
        throw new AppException({
          code: ApiErrorCode.EMAIL_TAKEN,
          statusCode: HttpStatus.CONFLICT,
          message: 'An account with this email already exists',
          details: [{ field: 'email', message: 'Email is already registered' }],
        });
      }
      throw new AppException({
        code: ApiErrorCode.USERNAME_TAKEN,
        statusCode: HttpStatus.CONFLICT,
        message: 'This username is already taken',
        details: [{ field: 'username', message: 'Username is already taken' }],
      });
    }

    const passwordHash = await this.cryptoService.hashPassword(input.password);

    const user = await this.prisma.user.create({
      data: {
        fullName: input.fullName,
        username: input.username,
        email: input.email,
        phoneNumber: normalizedPhone.e164,
        phoneCountryCode: normalizedPhone.countryCode,
        passwordHash,
        isEmailVerified: false,
        isPhoneVerified: false,
      },
    });

    const verificationEmailSent = await this.issueAndSendOtp(user, 'EMAIL_VERIFICATION');

    return {
      user: this.toAuthUserDto(user),
      verificationEmailSent,
      cooldownSeconds: AUTH_CONSTANTS.OTP_RESEND_COOLDOWN_SECONDS,
      message: verificationEmailSent
        ? 'Account created. Enter the 6-digit code sent to your email.'
        : 'Account created, but we could not send the email right now. Please request a new code.',
    };
  }

  async sendOtp(input: SendOtpInput): Promise<SendOtpResult> {
    const genericResponse: SendOtpResult = {
      sent: true,
      cooldownSeconds: AUTH_CONSTANTS.OTP_RESEND_COOLDOWN_SECONDS,
      expiresInSeconds: AUTH_CONSTANTS.OTP_EXPIRY_MINUTES * 60,
      message: 'If an eligible account exists for this email, a verification code has been sent.',
    };

    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user) {
      return genericResponse;
    }

    if (input.purpose === 'EMAIL_VERIFICATION' && user.isEmailVerified) {
      return genericResponse;
    }

    if (input.purpose === 'PASSWORD_RESET' && !user.isEmailVerified) {
      return genericResponse;
    }

    await this.issueAndSendOtp(user, input.purpose);
    return genericResponse;
  }

  async verifyEmail(
    input: VerifyEmailInput,
    meta: RequestMeta,
  ): Promise<{ user: AuthUserDto; rawToken: string; expiresAt: Date }> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || user.isEmailVerified) {
      throw new AppException({
        code: ApiErrorCode.OTP_INVALID,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid or expired verification code',
      });
    }

    await this.verifyAndConsumeOtp(user, 'EMAIL_VERIFICATION', input.otp);

    const now = new Date();
    const rawToken = this.cryptoService.generateSessionToken();
    const tokenHash = this.cryptoService.hashSessionToken(rawToken);
    const expiresAt = this.computeSessionExpiry(now);
    const clientType = this.mapClientType(input.clientType);

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      const savedUser = await tx.user.update({
        where: { id: user.id },
        data: {
          isEmailVerified: true,
          emailVerifiedAt: now,
        },
      });

      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash,
          clientType,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          expiresAt,
          lastUsedAt: now,
        },
      });

      return savedUser;
    });

    return {
      user: this.toAuthUserDto(updatedUser),
      rawToken,
      expiresAt,
    };
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<SessionIssueResult> {
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: input.identifier }, { username: input.identifier }],
      },
    });

    if (!user) {
      await this.cryptoService.verifyDummyPassword(input.password);
      throw new AppException({
        code: ApiErrorCode.INVALID_CREDENTIALS,
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Invalid email, username, or password',
      });
    }

    const passwordValid = await this.cryptoService.verifyPassword(
      user.passwordHash,
      input.password,
    );

    if (!passwordValid) {
      throw new AppException({
        code: ApiErrorCode.INVALID_CREDENTIALS,
        statusCode: HttpStatus.UNAUTHORIZED,
        message: 'Invalid email, username, or password',
      });
    }

    if (!user.isEmailVerified) {
      throw new AppException({
        code: ApiErrorCode.ACCOUNT_NOT_VERIFIED,
        statusCode: HttpStatus.FORBIDDEN,
        message: 'Please verify your email address before logging in',
      });
    }

    const now = new Date();
    const rawToken = this.cryptoService.generateSessionToken();
    const tokenHash = this.cryptoService.hashSessionToken(rawToken);
    const expiresAt = this.computeSessionExpiry(now);

    await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        clientType: this.mapClientType(input.clientType),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt,
        lastUsedAt: now,
      },
    });

    return {
      user: this.toAuthUserDto(user),
      rawToken,
      expiresAt,
    };
  }

  async validateSession(rawToken: string): Promise<AuthenticatedContext | null> {
    if (!rawToken) {
      return null;
    }

    const tokenHash = this.cryptoService.hashSessionToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.revokedAt !== null) {
      return null;
    }

    const now = new Date();
    if (session.expiresAt <= now || !session.user.isEmailVerified) {
      return null;
    }

    // Throttle lastUsedAt updates to avoid unnecessary writes on every request
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    if (session.lastUsedAt < fiveMinutesAgo) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastUsedAt: now },
      });
    }

    return {
      user: this.toAuthUserDto(session.user),
      sessionId: session.id,
      sessionExpiresAt: session.expiresAt.toISOString(),
    };
  }

  async logout(rawToken: string | undefined): Promise<LogoutResult> {
    if (rawToken) {
      const tokenHash = this.cryptoService.hashSessionToken(rawToken);
      await this.prisma.session.updateMany({
        where: {
          tokenHash,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    }

    return { loggedOut: true };
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<UpdateProfileResult> {
    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.profileCompleted !== undefined
          ? { profileCompleted: input.profileCompleted }
          : {}),
      },
    });

    return { user: this.toAuthUserDto(updatedUser) };
  }

  async requestPasswordReset(
    input: RequestPasswordResetInput,
  ): Promise<PasswordResetRequestResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (user && user.isEmailVerified) {
      await this.issueAndSendOtp(user, 'PASSWORD_RESET');
    }

    return {
      requested: true,
      message: 'If an eligible account exists for this email, a password reset code has been sent.',
    };
  }

  async confirmPasswordReset(
    input: ConfirmPasswordResetInput,
  ): Promise<PasswordResetConfirmResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || !user.isEmailVerified) {
      throw new AppException({
        code: ApiErrorCode.OTP_INVALID,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid or expired reset code',
      });
    }

    await this.verifyAndConsumeOtp(user, 'PASSWORD_RESET', input.otp);

    const newPasswordHash = await this.cryptoService.hashPassword(input.newPassword);
    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newPasswordHash,
          tokenVersion: { increment: 1 },
        },
      }),
      this.prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    return {
      reset: true,
      message: 'Your password has been updated. Please sign in with your new password.',
    };
  }

  private async issueAndSendOtp(user: User, purpose: OtpPurpose): Promise<boolean> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const [latestOtp, recentCount] = await Promise.all([
      this.prisma.emailOtp.findFirst({
        where: { userId: user.id, purpose },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.emailOtp.count({
        where: {
          userId: user.id,
          purpose,
          createdAt: { gte: oneHourAgo },
        },
      }),
    ]);

    if (latestOtp) {
      const elapsedSeconds = Math.floor((now.getTime() - latestOtp.createdAt.getTime()) / 1000);
      if (elapsedSeconds < AUTH_CONSTANTS.OTP_RESEND_COOLDOWN_SECONDS) {
        const retryAfter = AUTH_CONSTANTS.OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        throw new AppException({
          code: ApiErrorCode.OTP_COOLDOWN,
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Please wait ${retryAfter} seconds before requesting another code`,
          retryAfterSeconds: retryAfter,
        });
      }
    }

    if (recentCount >= AUTH_CONSTANTS.OTP_MAX_SENDS_PER_HOUR) {
      throw new AppException({
        code: ApiErrorCode.OTP_RATE_LIMITED,
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: 'Too many verification code requests. Please try again later.',
        retryAfterSeconds: 3600,
      });
    }

    const otp = this.cryptoService.generateOtpCode();
    const otpHash = this.cryptoService.hashOtp(user.email, purpose, otp);
    const expiresAt = new Date(now.getTime() + AUTH_CONSTANTS.OTP_EXPIRY_MINUTES * 60 * 1000);

    await this.prisma.$transaction([
      this.prisma.emailOtp.updateMany({
        where: {
          userId: user.id,
          purpose,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      }),
      this.prisma.emailOtp.create({
        data: {
          userId: user.id,
          email: user.email,
          purpose,
          otpHash,
          expiresAt,
          maxAttempts: AUTH_CONSTANTS.OTP_MAX_ATTEMPTS,
        },
      }),
    ]);

    return this.emailService.sendOtpEmail({
      to: user.email,
      fullName: user.fullName,
      otp,
      purpose,
      expiresInMinutes: AUTH_CONSTANTS.OTP_EXPIRY_MINUTES,
    });
  }

  private async verifyAndConsumeOtp(user: User, purpose: OtpPurpose, otp: string): Promise<void> {
    const otpRecord = await this.prisma.emailOtp.findFirst({
      where: {
        userId: user.id,
        purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      throw new AppException({
        code: ApiErrorCode.OTP_INVALID,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid or expired verification code',
      });
    }

    const now = new Date();
    if (otpRecord.expiresAt <= now) {
      await this.prisma.emailOtp.update({
        where: { id: otpRecord.id },
        data: { consumedAt: now },
      });
      throw new AppException({
        code: ApiErrorCode.OTP_EXPIRED,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Verification code has expired. Please request a new code.',
      });
    }

    if (otpRecord.attempts >= otpRecord.maxAttempts) {
      await this.prisma.emailOtp.update({
        where: { id: otpRecord.id },
        data: { consumedAt: now },
      });
      throw new AppException({
        code: ApiErrorCode.OTP_MAX_ATTEMPTS,
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: 'Maximum verification attempts exceeded. Please request a new code.',
      });
    }

    const isMatch = this.cryptoService.verifyOtpHash(user.email, purpose, otp, otpRecord.otpHash);
    if (!isMatch) {
      const nextAttempts = otpRecord.attempts + 1;
      const exhausted = nextAttempts >= otpRecord.maxAttempts;
      await this.prisma.emailOtp.update({
        where: { id: otpRecord.id },
        data: {
          attempts: nextAttempts,
          ...(exhausted ? { consumedAt: now } : {}),
        },
      });

      if (exhausted) {
        throw new AppException({
          code: ApiErrorCode.OTP_MAX_ATTEMPTS,
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Maximum verification attempts exceeded. Please request a new code.',
        });
      }

      throw new AppException({
        code: ApiErrorCode.OTP_INVALID,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid verification code',
      });
    }

    // Atomic single-use claim to prevent concurrent OTP reuse
    const claimed = await this.prisma.emailOtp.updateMany({
      where: {
        id: otpRecord.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    if (claimed.count !== 1) {
      throw new AppException({
        code: ApiErrorCode.OTP_INVALID,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Verification code has already been used',
      });
    }
  }

  private computeSessionExpiry(from: Date): Date {
    return new Date(from.getTime() + this.config.sessionTtlDays * 24 * 60 * 60 * 1000);
  }

  private mapClientType(clientType?: SessionClientType): PrismaClientType {
    return clientType === 'mobile' ? 'MOBILE' : 'WEB';
  }
}
