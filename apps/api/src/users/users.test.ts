import { Test } from '@nestjs/testing';
import type { Session, User } from '@ping/database';
import { ApiErrorCode } from '@ping/shared';
import cookieParser from 'cookie-parser';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before, beforeEach } from 'node:test';
import 'reflect-metadata';
import request from 'supertest';
import { AppModule } from '../app.module';
import { AuthService } from '../auth/auth.service';
import { CryptoService } from '../auth/crypto.service';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';

class ProfilePrismaMock {
  users: User[] = [];
  sessions: Session[] = [];

  reset(): void {
    this.users = [];
    this.sessions = [];
  }

  seedUser(overrides: Partial<User> = {}): User {
    const now = new Date();
    const user: User = {
      id: randomUUID(),
      fullName: 'Ada Lovelace',
      username: 'ada_lovelace',
      email: 'ada@example.com',
      phoneNumber: '+14155552671',
      phoneCountryCode: '+1',
      passwordHash: '$argon2id$mock',
      isEmailVerified: true,
      isPhoneVerified: false,
      emailVerifiedAt: now,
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
      ...overrides,
    };
    this.users.push(user);
    return { ...user };
  }

  seedSession(userId: string, tokenHash: string): Session {
    const now = new Date();
    const session: Session = {
      id: randomUUID(),
      userId,
      tokenHash,
      clientType: 'WEB',
      userAgent: 'test',
      ipAddress: '127.0.0.1',
      expiresAt: new Date(now.getTime() + 86400_000),
      revokedAt: null,
      lastUsedAt: now,
      createdAt: now,
    };
    this.sessions.push(session);
    return { ...session };
  }

  private applySelect<T extends Record<string, unknown>>(
    row: T,
    select?: Record<string, boolean>,
  ): Record<string, unknown> {
    if (!select) return { ...row };
    const out: Record<string, unknown> = {};
    for (const [key, enabled] of Object.entries(select)) {
      if (enabled) out[key] = row[key];
    }
    return out;
  }

  user = {
    findUnique: async (args: {
      where: { id?: string; username?: string; email?: string };
      select?: Record<string, boolean>;
    }): Promise<Record<string, unknown> | null> => {
      const found = this.users.find(
        (u) =>
          (args.where.id !== undefined && u.id === args.where.id) ||
          (args.where.username !== undefined && u.username === args.where.username) ||
          (args.where.email !== undefined && u.email === args.where.email),
      );
      return found ? this.applySelect(found, args.select) : null;
    },
    findFirst: async (args: {
      where: { username?: string; isEmailVerified?: boolean };
      select?: Record<string, boolean>;
    }): Promise<Record<string, unknown> | null> => {
      const found = this.users.find(
        (u) =>
          (args.where.username === undefined || u.username === args.where.username) &&
          (args.where.isEmailVerified === undefined ||
            u.isEmailVerified === args.where.isEmailVerified),
      );
      return found ? this.applySelect(found, args.select) : null;
    },
    update: async (args: { where: { id: string }; data: Partial<User> }): Promise<User> => {
      const idx = this.users.findIndex((u) => u.id === args.where.id);
      if (idx === -1) throw new Error('User not found');
      const updated: User = {
        ...this.users[idx]!,
        ...args.data,
        updatedAt: new Date(),
      };
      this.users[idx] = updated;
      return { ...updated };
    },
  };

  session = {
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
  };

  follow = {
    findUnique: async (): Promise<null> => null,
  };
}

runUsersTests();

function runUsersTests(): void {
  const prismaMock = new ProfilePrismaMock();
  const crypto = new CryptoService();

  let app: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>
  > extends infer M
    ? M extends { createNestApplication: (...args: never[]) => infer A }
      ? Awaited<A>
      : never
    : never;

  before(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(EmailService)
      .useValue({ sendOtpEmail: async () => true })
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    // Verify AuthService is wired
    assert.ok(moduleRef.get(AuthService));
  });

  beforeEach(() => {
    prismaMock.reset();
  });

  after(async () => {
    await app.close();
  });

  test('Unauthorized requests to GET /users/me and PATCH /users/me are rejected', async () => {
    const server = app.getHttpServer();

    await request(server).get('/users/me').expect(401);
    await request(server).patch('/users/me').send({ fullName: 'Hacker' }).expect(401);
  });

  test('Authenticated user can retrieve and update their own profile, including images and handle', async () => {
    const server = app.getHttpServer();
    const user = prismaMock.seedUser();
    const rawToken = crypto.generateSessionToken();
    prismaMock.seedSession(user.id, crypto.hashSessionToken(rawToken));

    const meRes = await request(server)
      .get('/users/me')
      .set('Authorization', `Bearer ${rawToken}`)
      .expect(200);
    assert.equal(meRes.body.data.user.username, 'ada_lovelace');

    const updateRes = await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${rawToken}`)
      .send({
        fullName: 'Augusta Ada King',
        username: 'ada_king',
        bio: 'First computer programmer.',
        avatarUrl: 'https://example.com/ada-avatar.png',
        coverImageUrl: 'https://example.com/ada-cover.jpg',
      })
      .expect(200);

    assert.equal(updateRes.body.data.user.fullName, 'Augusta Ada King');
    assert.equal(updateRes.body.data.user.username, 'ada_king');
    assert.equal(updateRes.body.data.user.bio, 'First computer programmer.');
    assert.equal(updateRes.body.data.user.avatarUrl, 'https://example.com/ada-avatar.png');
    assert.equal(updateRes.body.data.user.coverImageUrl, 'https://example.com/ada-cover.jpg');
    assert.equal(updateRes.body.data.user.profileCompleted, true);

    // Clear avatar via empty string
    const clearRes = await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${rawToken}`)
      .send({ avatarUrl: '' })
      .expect(200);
    assert.equal(clearRes.body.data.user.avatarUrl, null);
  });

  test('Duplicate username and invalid inputs are rejected properly', async () => {
    const server = app.getHttpServer();
    const ada = prismaMock.seedUser({ username: 'ada_lovelace', email: 'ada@example.com' });
    prismaMock.seedUser({ username: 'grace_hopper', email: 'grace@example.com' });

    const rawToken = crypto.generateSessionToken();
    prismaMock.seedSession(ada.id, crypto.hashSessionToken(rawToken));

    // Attempt to claim Grace's username
    const dupRes = await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${rawToken}`)
      .send({ username: 'grace_hopper' })
      .expect(409);
    assert.equal(dupRes.body.error.code, ApiErrorCode.USERNAME_TAKEN);

    // Keeping own username succeeds
    await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${rawToken}`)
      .send({ username: 'ada_lovelace', bio: 'Updated bio' })
      .expect(200);

    // Invalid URL & overlong bio rejected
    await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${rawToken}`)
      .send({ avatarUrl: 'javascript:alert(1)' })
      .expect(400);

    await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${rawToken}`)
      .send({ bio: 'x'.repeat(161) })
      .expect(400);
  });

  test('Username availability and public profile retrieval protect sensitive fields', async () => {
    const server = app.getHttpServer();
    const ada = prismaMock.seedUser({
      username: 'ada_lovelace',
      email: 'ada@example.com',
      bio: 'Mathematician',
      followersCount: 12,
      followingCount: 4,
    });
    prismaMock.seedUser({
      username: 'unverified_user',
      email: 'unverified@example.com',
      isEmailVerified: false,
    });

    const rawToken = crypto.generateSessionToken();
    prismaMock.seedSession(ada.id, crypto.hashSessionToken(rawToken));

    // Own username is available to self, unavailable to anonymous
    const selfCheck = await request(server)
      .get('/users/check-username?username=ada_lovelace')
      .set('Authorization', `Bearer ${rawToken}`)
      .expect(200);
    assert.equal(selfCheck.body.data.available, true);

    const anonCheck = await request(server)
      .get('/users/check-username?username=ada_lovelace')
      .expect(200);
    assert.equal(anonCheck.body.data.available, false);

    const freeCheck = await request(server)
      .get('/users/check-username?username=new_handle')
      .expect(200);
    assert.equal(freeCheck.body.data.available, true);

    // Public profile retrieval for owner
    const ownerProfile = await request(server)
      .get('/users/ada_lovelace')
      .set('Authorization', `Bearer ${rawToken}`)
      .expect(200);
    assert.equal(ownerProfile.body.data.isOwner, true);
    assert.equal(ownerProfile.body.data.profile.username, 'ada_lovelace');
    assert.equal(ownerProfile.body.data.profile.followersCount, 12);
    assert.equal(ownerProfile.body.data.profile.email, undefined);
    assert.equal(ownerProfile.body.data.profile.phoneNumber, undefined);
    assert.equal(ownerProfile.body.data.profile.passwordHash, undefined);

    // Public profile retrieval for anonymous viewer
    const publicProfile = await request(server).get('/users/ada_lovelace').expect(200);
    assert.equal(publicProfile.body.data.isOwner, false);

    // Unverified or non-existent profiles return 404
    await request(server).get('/users/unverified_user').expect(404);
    await request(server).get('/users/does_not_exist').expect(404);
  });
}
