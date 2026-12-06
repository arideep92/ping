import { Test } from '@nestjs/testing';
import type { EmailOtp, OtpPurpose, Session, User } from '@ping/database';
import { AUTH_CONSTANTS, ApiErrorCode } from '@ping/shared';
import cookieParser from 'cookie-parser';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before, beforeEach } from 'node:test';
import 'reflect-metadata';
import request from 'supertest';
import { AppModule } from '../app.module';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { isOriginAllowed, loadAppConfig } from '../config/env';
import { EmailService, type SendOtpEmailParams } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { CryptoService } from './crypto.service';

class InMemoryPrismaMock {
  users: User[] = [];
  emailOtps: EmailOtp[] = [];
  sessions: Session[] = [];

  reset(): void {
    this.users = [];
    this.emailOtps = [];
    this.sessions = [];
  }

  user = {
    findFirst: async (args: {
      where: { OR?: Array<{ email?: string; username?: string }> };
    }): Promise<User | null> => {
      const orList = args.where.OR ?? [];
      return (
        this.users.find((u) =>
          orList.some(
            (cond) =>
              (cond.email !== undefined && u.email === cond.email) ||
              (cond.username !== undefined && u.username === cond.username),
          ),
        ) ?? null
      );
    },
    findUnique: async (args: { where: { email?: string; id?: string } }): Promise<User | null> => {
      if (args.where.email !== undefined) {
        return this.users.find((u) => u.email === args.where.email) ?? null;
      }
      if (args.where.id !== undefined) {
        return this.users.find((u) => u.id === args.where.id) ?? null;
      }
      return null;
    },
    create: async (args: {
      data: {
        fullName: string;
        username: string;
        email: string;
        phoneNumber: string;
        phoneCountryCode: string;
        passwordHash: string;
        isEmailVerified: boolean;
        isPhoneVerified: boolean;
      };
    }): Promise<User> => {
      const now = new Date();
      const created: User = {
        id: randomUUID(),
        fullName: args.data.fullName,
        username: args.data.username,
        email: args.data.email,
        phoneNumber: args.data.phoneNumber,
        phoneCountryCode: args.data.phoneCountryCode,
        passwordHash: args.data.passwordHash,
        isEmailVerified: args.data.isEmailVerified,
        isPhoneVerified: args.data.isPhoneVerified,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        bio: null,
        avatarUrl: null,
        avatarFileId: null,
        coverImageUrl: null,
        coverImageFileId: null,
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        profileCompleted: false,
        tokenVersion: 1,
        createdAt: now,
        updatedAt: now,
      };
      this.users.push(created);
      return { ...created };
    },
    update: async (args: {
      where: { id: string };
      data: Omit<Partial<User>, 'tokenVersion'> & {
        tokenVersion?: number | { increment: number };
      };
    }): Promise<User> => {
      const idx = this.users.findIndex((u) => u.id === args.where.id);
      if (idx === -1) throw new Error('User not found');
      const current = this.users[idx]!;
      const tokenVersionUpdate = args.data.tokenVersion;
      const nextTokenVersion =
        typeof tokenVersionUpdate === 'object' && tokenVersionUpdate !== null
          ? current.tokenVersion + tokenVersionUpdate.increment
          : (tokenVersionUpdate ?? current.tokenVersion);

      const updated: User = {
        ...current,
        ...args.data,
        tokenVersion: nextTokenVersion,
        updatedAt: new Date(),
      };
      this.users[idx] = updated;
      return { ...updated };
    },
  };

  emailOtp = {
    findFirst: async (args: {
      where: { userId: string; purpose: OtpPurpose; consumedAt?: null };
      orderBy?: { createdAt: 'desc' };
    }): Promise<EmailOtp | null> => {
      const matches = this.emailOtps.filter(
        (o) =>
          o.userId === args.where.userId &&
          o.purpose === args.where.purpose &&
          (args.where.consumedAt === undefined || o.consumedAt === args.where.consumedAt),
      );
      matches.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return matches[0] ? { ...matches[0] } : null;
    },
    count: async (args: {
      where: { userId: string; purpose: OtpPurpose; createdAt?: { gte: Date } };
    }): Promise<number> => {
      return this.emailOtps.filter(
        (o) =>
          o.userId === args.where.userId &&
          o.purpose === args.where.purpose &&
          (!args.where.createdAt || o.createdAt >= args.where.createdAt.gte),
      ).length;
    },
    create: async (args: {
      data: {
        userId: string;
        email: string;
        purpose: OtpPurpose;
        otpHash: string;
        expiresAt: Date;
        maxAttempts: number;
      };
    }): Promise<EmailOtp> => {
      const created: EmailOtp = {
        id: randomUUID(),
        userId: args.data.userId,
        email: args.data.email,
        purpose: args.data.purpose,
        otpHash: args.data.otpHash,
        expiresAt: args.data.expiresAt,
        consumedAt: null,
        attempts: 0,
        maxAttempts: args.data.maxAttempts,
        createdAt: new Date(),
      };
      this.emailOtps.push(created);
      return { ...created };
    },
    update: async (args: { where: { id: string }; data: Partial<EmailOtp> }): Promise<EmailOtp> => {
      const idx = this.emailOtps.findIndex((o) => o.id === args.where.id);
      if (idx === -1) throw new Error('OTP not found');
      const updated = { ...this.emailOtps[idx]!, ...args.data };
      this.emailOtps[idx] = updated;
      return { ...updated };
    },
    updateMany: async (args: {
      where: { id?: string; userId?: string; purpose?: OtpPurpose; consumedAt?: null };
      data: Partial<EmailOtp>;
    }): Promise<{ count: number }> => {
      let count = 0;
      this.emailOtps = this.emailOtps.map((o) => {
        const matchId = args.where.id === undefined || o.id === args.where.id;
        const matchUser = args.where.userId === undefined || o.userId === args.where.userId;
        const matchPurpose = args.where.purpose === undefined || o.purpose === args.where.purpose;
        const matchConsumed =
          args.where.consumedAt === undefined || o.consumedAt === args.where.consumedAt;
        if (matchId && matchUser && matchPurpose && matchConsumed) {
          count += 1;
          return { ...o, ...args.data };
        }
        return o;
      });
      return { count };
    },
  };

  session = {
    create: async (args: {
      data: {
        userId: string;
        tokenHash: string;
        clientType: 'WEB' | 'MOBILE';
        ipAddress?: string;
        userAgent?: string;
        expiresAt: Date;
        lastUsedAt: Date;
      };
    }): Promise<Session> => {
      const created: Session = {
        id: randomUUID(),
        userId: args.data.userId,
        tokenHash: args.data.tokenHash,
        clientType: args.data.clientType,
        ipAddress: args.data.ipAddress ?? null,
        userAgent: args.data.userAgent ?? null,
        expiresAt: args.data.expiresAt,
        revokedAt: null,
        lastUsedAt: args.data.lastUsedAt,
        createdAt: new Date(),
      };
      this.sessions.push(created);
      return { ...created };
    },
    findUnique: async (args: {
      where: { tokenHash: string };
      include?: { user: boolean };
    }): Promise<(Session & { user: User }) | null> => {
      const found = this.sessions.find((s) => s.tokenHash === args.where.tokenHash);
      if (!found) return null;
      const user = this.users.find((u) => u.id === found.userId);
      if (!user) return null;
      return { ...found, user: { ...user } };
    },
    update: async (args: { where: { id: string }; data: Partial<Session> }): Promise<Session> => {
      const idx = this.sessions.findIndex((s) => s.id === args.where.id);
      if (idx === -1) throw new Error('Session not found');
      const updated = { ...this.sessions[idx]!, ...args.data };
      this.sessions[idx] = updated;
      return { ...updated };
    },
    updateMany: async (args: {
      where: { tokenHash?: string; userId?: string; revokedAt?: null };
      data: Partial<Session>;
    }): Promise<{ count: number }> => {
      let count = 0;
      this.sessions = this.sessions.map((s) => {
        const matchHash =
          args.where.tokenHash === undefined || s.tokenHash === args.where.tokenHash;
        const matchUser = args.where.userId === undefined || s.userId === args.where.userId;
        const matchRevoked =
          args.where.revokedAt === undefined || s.revokedAt === args.where.revokedAt;
        if (matchHash && matchUser && matchRevoked) {
          count += 1;
          return { ...s, ...args.data };
        }
        return s;
      });
      return { count };
    },
  };

  async $transaction<T>(
    fnOrPromises: ((tx: this) => Promise<T>) | Array<Promise<unknown>>,
  ): Promise<T> {
    if (typeof fnOrPromises === 'function') {
      return fnOrPromises(this);
    }
    const results = await Promise.all(fnOrPromises);
    return results as unknown as T;
  }
}

describeOrRun();

function describeOrRun(): void {
  const prismaMock = new InMemoryPrismaMock();
  const sentEmails: SendOtpEmailParams[] = [];

  const emailMock = {
    sendOtpEmail: async (params: SendOtpEmailParams): Promise<boolean> => {
      sentEmails.push(params);
      return true;
    },
  };

  let app: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>
  > extends infer M
    ? M extends { createNestApplication: (...args: never[]) => infer A }
      ? Awaited<A>
      : never
    : never;

  before(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        CryptoService,
        AuthGuard,
        { provide: PrismaService, useValue: prismaMock },
        { provide: EmailService, useValue: emailMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  beforeEach(() => {
    prismaMock.reset();
    sentEmails.length = 0;
  });

  after(async () => {
    await app.close();
  });

  test('CryptoService uses Argon2id and constant-time HMAC verification', async () => {
    const crypto = new CryptoService();
    const hash = await crypto.hashPassword('StrongPass123');
    assert.ok(hash.startsWith('$argon2id$'));
    assert.equal(await crypto.verifyPassword(hash, 'StrongPass123'), true);
    assert.equal(await crypto.verifyPassword(hash, 'WrongPass123'), false);

    const otp = crypto.generateOtpCode();
    assert.match(otp, /^\d{6}$/);
    const otpHash = crypto.hashOtp('ada@example.com', 'EMAIL_VERIFICATION', otp);
    assert.notEqual(otpHash, otp);
    assert.equal(crypto.verifyOtpHash('ada@example.com', 'EMAIL_VERIFICATION', otp, otpHash), true);
    assert.equal(
      crypto.verifyOtpHash('other@example.com', 'EMAIL_VERIFICATION', otp, otpHash),
      false,
    );
    assert.equal(crypto.verifyOtpHash('ada@example.com', 'PASSWORD_RESET', otp, otpHash), false);
  });

  test('Full web auth lifecycle: register -> verify email -> me -> profile -> logout -> login', async () => {
    const server = app.getHttpServer();

    const regRes = await request(server)
      .post('/auth/register')
      .send({
        fullName: 'Ada Lovelace',
        username: 'Ada_Lovelace',
        countryCode: '+1',
        phoneNumber: '(415) 555-2671',
        email: 'ADA@Example.com',
        password: 'Password123',
      })
      .expect(201);

    assert.equal(regRes.body.success, true);
    assert.equal(regRes.body.data.user.username, 'ada_lovelace');
    assert.equal(regRes.body.data.user.email, 'ada@example.com');
    assert.equal(regRes.body.data.user.phoneNumber, '+14155552671');
    assert.equal(regRes.body.data.user.isEmailVerified, false);
    assert.equal(regRes.body.data.user.isPhoneVerified, false);
    assert.equal(regRes.body.data.user.passwordHash, undefined);
    assert.equal(sentEmails.length, 1);

    // Duplicate email & duplicate username rejected
    const dupEmail = await request(server)
      .post('/auth/register')
      .send({
        fullName: 'Other User',
        username: 'other_user',
        countryCode: '+1',
        phoneNumber: '4155552672',
        email: 'ada@example.com',
        password: 'Password123',
      })
      .expect(409);
    assert.equal(dupEmail.body.error.code, ApiErrorCode.EMAIL_TAKEN);

    const dupUsername = await request(server)
      .post('/auth/register')
      .send({
        fullName: 'Other User',
        username: 'ada_lovelace',
        countryCode: '+1',
        phoneNumber: '4155552672',
        email: 'other@example.com',
        password: 'Password123',
      })
      .expect(409);
    assert.equal(dupUsername.body.error.code, ApiErrorCode.USERNAME_TAKEN);

    // Unverified login blocked; wrong password returns generic INVALID_CREDENTIALS
    const wrongPassLogin = await request(server)
      .post('/auth/login')
      .send({ identifier: 'ada@example.com', password: 'WrongPassword1' })
      .expect(401);
    assert.equal(wrongPassLogin.body.error.code, ApiErrorCode.INVALID_CREDENTIALS);

    const unverifiedLogin = await request(server)
      .post('/auth/login')
      .send({ identifier: 'ada_lovelace', password: 'Password123' })
      .expect(403);
    assert.equal(unverifiedLogin.body.error.code, ApiErrorCode.ACCOUNT_NOT_VERIFIED);

    // Verify email with captured OTP
    const otp = sentEmails[0]!.otp;
    const verifyRes = await request(server)
      .post('/auth/verify-email')
      .send({ email: 'ada@example.com', otp })
      .expect(200);

    assert.equal(verifyRes.body.data.verified, true);
    assert.equal(verifyRes.body.data.user.isEmailVerified, true);
    assert.equal(verifyRes.body.data.user.isPhoneVerified, false);
    assert.equal(verifyRes.body.data.sessionToken, undefined);

    const setCookie = verifyRes.headers['set-cookie'];
    assert.ok(Array.isArray(setCookie) && setCookie.length > 0);
    assert.ok(setCookie[0]!.includes(`${AUTH_CONSTANTS.SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie[0]!.includes('HttpOnly'));

    // Single-use OTP check
    await request(server)
      .post('/auth/verify-email')
      .send({ email: 'ada@example.com', otp })
      .expect(400);

    // GET /auth/me with cookie
    const meRes = await request(server).get('/auth/me').set('Cookie', setCookie).expect(200);
    assert.equal(meRes.body.data.user.username, 'ada_lovelace');

    // PATCH /auth/profile
    const profileRes = await request(server)
      .patch('/auth/profile')
      .set('Cookie', setCookie)
      .send({ bio: 'Building on Ping', profileCompleted: true })
      .expect(200);
    assert.equal(profileRes.body.data.user.bio, 'Building on Ping');
    assert.equal(profileRes.body.data.user.profileCompleted, true);

    // Logout revokes session
    await request(server).post('/auth/logout').set('Cookie', setCookie).expect(200);
    await request(server).get('/auth/me').set('Cookie', setCookie).expect(401);

    // Login again using username
    const loginRes = await request(server)
      .post('/auth/login')
      .send({ identifier: 'ada_lovelace', password: 'Password123' })
      .expect(200);
    assert.ok(loginRes.headers['set-cookie']);
    assert.equal(loginRes.body.data.user.email, 'ada@example.com');
  });

  test('Mobile client receives Bearer token and uses Authorization header', async () => {
    const server = app.getHttpServer();

    await request(server)
      .post('/auth/register')
      .send({
        fullName: 'Grace Hopper',
        username: 'grace_h',
        countryCode: '+1',
        phoneNumber: '4155552699',
        email: 'grace@example.com',
        password: 'Password123',
      })
      .expect(201);

    const otp = sentEmails[0]!.otp;
    const verifyRes = await request(server)
      .post('/auth/verify-email')
      .send({ email: 'grace@example.com', otp, clientType: 'mobile' })
      .expect(200);

    const token = verifyRes.body.data.sessionToken as string;
    assert.ok(typeof token === 'string' && token.length > 20);

    const meRes = await request(server)
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    assert.equal(meRes.body.data.user.username, 'grace_h');

    await request(server).post('/auth/logout').set('Authorization', `Bearer ${token}`).expect(200);

    await request(server).get('/auth/me').set('Authorization', `Bearer ${token}`).expect(401);
  });

  test('OTP security: cooldown, max attempts, expiry, and password reset recovery', async () => {
    const server = app.getHttpServer();

    await request(server)
      .post('/auth/register')
      .send({
        fullName: 'Alan Turing',
        username: 'alan_t',
        countryCode: '+44',
        phoneNumber: '2079460958',
        email: 'alan@example.com',
        password: 'Password123',
      })
      .expect(201);

    // Immediate resend triggers 60s cooldown
    const cooldownRes = await request(server)
      .post('/auth/send-otp')
      .send({ email: 'alan@example.com' })
      .expect(429);
    assert.equal(cooldownRes.body.error.code, ApiErrorCode.OTP_COOLDOWN);
    assert.ok(cooldownRes.body.error.retryAfterSeconds > 0);

    // 5 wrong attempts lock OTP
    const correctOtp = sentEmails[0]!.otp;
    const wrongOtp = correctOtp === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) {
      const badTry = await request(server)
        .post('/auth/verify-email')
        .send({ email: 'alan@example.com', otp: wrongOtp })
        .expect(400);
      assert.equal(badTry.body.error.code, ApiErrorCode.OTP_INVALID);
    }
    const fifthTry = await request(server)
      .post('/auth/verify-email')
      .send({ email: 'alan@example.com', otp: wrongOtp })
      .expect(429);
    assert.equal(fifthTry.body.error.code, ApiErrorCode.OTP_MAX_ATTEMPTS);

    // Simulate cooldown passed and issue new OTP, then test expiry
    prismaMock.emailOtps[0]!.createdAt = new Date(Date.now() - 120 * 1000);
    await request(server).post('/auth/send-otp').send({ email: 'alan@example.com' }).expect(200);

    const secondOtp = sentEmails[1]!.otp;
    prismaMock.emailOtps[1]!.expiresAt = new Date(Date.now() - 1000);
    const expiredRes = await request(server)
      .post('/auth/verify-email')
      .send({ email: 'alan@example.com', otp: secondOtp })
      .expect(400);
    assert.equal(expiredRes.body.error.code, ApiErrorCode.OTP_EXPIRED);

    // Request a fresh OTP and verify
    prismaMock.emailOtps[1]!.createdAt = new Date(Date.now() - 120 * 1000);
    await request(server).post('/auth/send-otp').send({ email: 'alan@example.com' }).expect(200);

    const thirdOtp = sentEmails[2]!.otp;
    const verifiedRes = await request(server)
      .post('/auth/verify-email')
      .send({ email: 'alan@example.com', otp: thirdOtp, clientType: 'mobile' })
      .expect(200);
    const sessionToken = verifiedRes.body.data.sessionToken as string;

    // Password reset recovery revokes active sessions
    await request(server)
      .post('/auth/password-reset/request')
      .send({ email: 'alan@example.com' })
      .expect(200);

    const resetOtp = sentEmails[3]!.otp;
    await request(server)
      .post('/auth/password-reset/confirm')
      .send({
        email: 'alan@example.com',
        otp: resetOtp,
        newPassword: 'NewPassword456',
      })
      .expect(200);

    // Old session revoked
    await request(server)
      .get('/auth/me')
      .set('Authorization', `Bearer ${sessionToken}`)
      .expect(401);

    // Old password rejected, new password works
    await request(server)
      .post('/auth/login')
      .send({ identifier: 'alan_t', password: 'Password123' })
      .expect(401);

    await request(server)
      .post('/auth/login')
      .send({ identifier: 'alan_t', password: 'NewPassword456' })
      .expect(200);
  });

  test('Regression: AppModule DI works even without design:paramtypes metadata', async () => {
    const savedControllerMeta = Reflect.getMetadata('design:paramtypes', AuthController);
    const savedServiceMeta = Reflect.getMetadata('design:paramtypes', AuthService);
    const savedGuardMeta = Reflect.getMetadata('design:paramtypes', AuthGuard);

    Reflect.deleteMetadata('design:paramtypes', AuthController);
    Reflect.deleteMetadata('design:paramtypes', AuthService);
    Reflect.deleteMetadata('design:paramtypes', AuthGuard);

    try {
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(PrismaService)
        .useValue(prismaMock)
        .overrideProvider(EmailService)
        .useValue(emailMock)
        .compile();

      const regressionApp = moduleRef.createNestApplication();
      regressionApp.use(cookieParser());
      regressionApp.useGlobalFilters(new AllExceptionsFilter());
      await regressionApp.init();

      try {
        const res = await request(regressionApp.getHttpServer())
          .post('/auth/register')
          .send({
            fullName: 'Linus Torvalds',
            username: 'linus_t',
            countryCode: '+1',
            phoneNumber: '4155552688',
            email: 'linus@example.com',
            password: 'Password123',
          })
          .expect(201);

        assert.equal(res.body.success, true);
        assert.equal(res.body.data.user.username, 'linus_t');
      } finally {
        await regressionApp.close();
      }
    } finally {
      if (savedControllerMeta) {
        Reflect.defineMetadata('design:paramtypes', savedControllerMeta, AuthController);
      }
      if (savedServiceMeta) {
        Reflect.defineMetadata('design:paramtypes', savedServiceMeta, AuthService);
      }
      if (savedGuardMeta) {
        Reflect.defineMetadata('design:paramtypes', savedGuardMeta, AuthGuard);
      }
    }
  });

  void test('isOriginAllowed permits LAN IPs in development while enforcing strict allowlist in production', () => {
    const devConfig = {
      ...loadAppConfig(),
      nodeEnv: 'development',
      allowedOrigins: ['http://localhost:3000'],
    };

    assert.equal(isOriginAllowed('http://localhost:3000', devConfig), true);
    assert.equal(isOriginAllowed('http://192.168.1.42:3000', devConfig), true);
    assert.equal(isOriginAllowed('http://10.0.0.15:3000', devConfig), true);
    assert.equal(isOriginAllowed('http://172.16.4.20:3000', devConfig), true);
    assert.equal(isOriginAllowed('https://evil.example.com', devConfig), false);

    const prodConfig = {
      ...devConfig,
      nodeEnv: 'production',
      allowedOrigins: ['https://ping.app'],
    };
    assert.equal(isOriginAllowed('https://ping.app', prodConfig), true);
    assert.equal(isOriginAllowed('http://192.168.1.42:3000', prodConfig), false);
    assert.equal(isOriginAllowed('http://localhost:3000', prodConfig), false);
  });
}
