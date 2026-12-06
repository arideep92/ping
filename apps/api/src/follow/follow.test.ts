import { Test } from '@nestjs/testing';
import type { Follow, Session, User } from '@ping/database';
import { ApiErrorCode } from '@ping/shared';
import cookieParser from 'cookie-parser';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before, beforeEach } from 'node:test';
import 'reflect-metadata';
import request from 'supertest';
import { AppModule } from '../app.module';
import { CryptoService } from '../auth/crypto.service';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';

class FollowPrismaMock {
  users: User[] = [];
  sessions: Session[] = [];
  follows: Follow[] = [];
  private seq = 0;

  reset(): void {
    this.users = [];
    this.sessions = [];
    this.follows = [];
    this.seq = 0;
  }

  seedUser(overrides: Partial<User> = {}): User {
    const now = new Date();
    const user: User = {
      id: randomUUID(),
      fullName: 'Test User',
      username: `user_${this.users.length + 1}`,
      email: `user_${this.users.length + 1}@example.com`,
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
      profileCompleted: true,
      tokenVersion: 1,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
    this.users.push(user);
    return { ...user };
  }

  seedSession(userId: string, tokenHash: string): void {
    const now = new Date();
    this.sessions.push({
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
    });
  }

  private applySelect<T extends Record<string, unknown>>(
    row: T,
    select?: Record<string, unknown>,
  ): Record<string, unknown> {
    if (!select) return { ...row };
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(select)) {
      if (val === true) out[key] = row[key];
    }
    return out;
  }

  user = {
    findUnique: async (args: {
      where: { id?: string; username?: string; email?: string };
      select?: Record<string, unknown>;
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
      select?: Record<string, unknown>;
    }): Promise<Record<string, unknown> | null> => {
      const found = this.users.find(
        (u) =>
          (args.where.username === undefined || u.username === args.where.username) &&
          (args.where.isEmailVerified === undefined ||
            u.isEmailVerified === args.where.isEmailVerified),
      );
      return found ? this.applySelect(found, args.select) : null;
    },
    update: async (args: {
      where: { id: string };
      data: {
        followersCount?: { increment?: number };
        followingCount?: { increment?: number };
      };
    }): Promise<User> => {
      const idx = this.users.findIndex((u) => u.id === args.where.id);
      if (idx === -1) throw new Error('User not found');
      const current = this.users[idx]!;
      const updated: User = {
        ...current,
        followersCount: current.followersCount + (args.data.followersCount?.increment ?? 0),
        followingCount: current.followingCount + (args.data.followingCount?.increment ?? 0),
        updatedAt: new Date(),
      };
      this.users[idx] = updated;
      return { ...updated };
    },
    updateMany: async (args: {
      where: {
        id?: string;
        followersCount?: { gt: number };
        followingCount?: { gt: number };
      };
      data: {
        followersCount?: { decrement?: number };
        followingCount?: { decrement?: number };
      };
    }): Promise<{ count: number }> => {
      let count = 0;
      this.users = this.users.map((u) => {
        const matchId = args.where.id === undefined || u.id === args.where.id;
        const matchFc =
          args.where.followersCount === undefined ||
          u.followersCount > args.where.followersCount.gt;
        const matchFgc =
          args.where.followingCount === undefined ||
          u.followingCount > args.where.followingCount.gt;
        if (matchId && matchFc && matchFgc) {
          count += 1;
          return {
            ...u,
            followersCount: Math.max(
              0,
              u.followersCount - (args.data.followersCount?.decrement ?? 0),
            ),
            followingCount: Math.max(
              0,
              u.followingCount - (args.data.followingCount?.decrement ?? 0),
            ),
          };
        }
        return u;
      });
      return { count };
    },
  };

  follow = {
    createMany: async (args: {
      data: Array<{ followerId: string; followingId: string }>;
      skipDuplicates?: boolean;
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const item of args.data) {
        const exists = this.follows.some(
          (f) => f.followerId === item.followerId && f.followingId === item.followingId,
        );
        if (!exists) {
          this.seq += 1;
          this.follows.push({
            id: `follow_${this.seq}`,
            followerId: item.followerId,
            followingId: item.followingId,
            createdAt: new Date(Date.now() + this.seq),
          });
          count += 1;
        }
      }
      return { count };
    },
    deleteMany: async (args: {
      where: { followerId: string; followingId: string };
    }): Promise<{ count: number }> => {
      const before = this.follows.length;
      this.follows = this.follows.filter(
        (f) =>
          !(f.followerId === args.where.followerId && f.followingId === args.where.followingId),
      );
      return { count: before - this.follows.length };
    },
    findUnique: async (args: {
      where: { followerId_followingId: { followerId: string; followingId: string } };
      select?: Record<string, boolean>;
    }): Promise<Record<string, unknown> | null> => {
      const found = this.follows.find(
        (f) =>
          f.followerId === args.where.followerId_followingId.followerId &&
          f.followingId === args.where.followerId_followingId.followingId,
      );
      return found ? this.applySelect(found, args.select) : null;
    },
    findMany: async (args: {
      where: {
        followerId?: string;
        followingId?: string | { in: string[] };
        follower?: { isEmailVerified: boolean };
        following?: { isEmailVerified: boolean };
      };
      take?: number;
      cursor?: { id: string };
      skip?: number;
      orderBy?: Array<Record<string, 'asc' | 'desc'>>;
      select?: {
        id?: boolean;
        createdAt?: boolean;
        followingId?: boolean;
        follower?: { select: Record<string, boolean> };
        following?: { select: Record<string, boolean> };
      };
    }): Promise<Array<Record<string, unknown>>> => {
      let matches = this.follows.filter((f) => {
        const matchFollower =
          args.where.followerId === undefined || f.followerId === args.where.followerId;
        let matchFollowing = true;
        if (typeof args.where.followingId === 'string') {
          matchFollowing = f.followingId === args.where.followingId;
        } else if (args.where.followingId && 'in' in args.where.followingId) {
          matchFollowing = args.where.followingId.in.includes(f.followingId);
        }
        return matchFollower && matchFollowing;
      });

      if (args.orderBy) {
        matches = [...matches].sort((a, b) => {
          const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
          if (timeDiff !== 0) return timeDiff;
          return b.id.localeCompare(a.id);
        });
      }

      if (args.cursor) {
        const idx = matches.findIndex((f) => f.id === args.cursor!.id);
        if (idx !== -1) {
          matches = matches.slice(idx + (args.skip ?? 0));
        }
      }

      if (args.take !== undefined) {
        matches = matches.slice(0, args.take);
      }

      return matches.map((f) => {
        const row: Record<string, unknown> = {};
        if (args.select?.id) row['id'] = f.id;
        if (args.select?.createdAt) row['createdAt'] = f.createdAt;
        if (args.select?.followingId) row['followingId'] = f.followingId;
        if (args.select?.follower) {
          const u = this.users.find((x) => x.id === f.followerId)!;
          row['follower'] = this.applySelect(u, args.select.follower.select);
        }
        if (args.select?.following) {
          const u = this.users.find((x) => x.id === f.followingId)!;
          row['following'] = this.applySelect(u, args.select.following.select);
        }
        return row;
      });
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

  notificationPreference = {
    findUnique: async (): Promise<null> => null,
  };

  notification = {
    create: async (): Promise<Record<string, unknown>> => ({
      id: randomUUID(),
      type: 'FOLLOW',
      isRead: false,
      createdAt: new Date(),
      readAt: null,
      actor: { id: 'a', fullName: 'A', username: 'a', avatarUrl: null },
      post: null,
      reply: null,
    }),
    count: async (): Promise<number> => 0,
  };

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }
}

runFollowTests();

function runFollowTests(): void {
  const prismaMock = new FollowPrismaMock();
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
  });

  beforeEach(() => {
    prismaMock.reset();
  });

  after(async () => {
    await app.close();
  });

  function authUser(overrides: Partial<User> = {}): { user: User; token: string } {
    const user = prismaMock.seedUser(overrides);
    const token = crypto.generateSessionToken();
    prismaMock.seedSession(user.id, crypto.hashSessionToken(token));
    return { user, token };
  }

  test('Unauthenticated follow, unfollow, and me endpoints return 401', async () => {
    const server = app.getHttpServer();
    prismaMock.seedUser({ username: 'ada_lovelace' });

    await request(server).post('/users/ada_lovelace/follow').expect(401);
    await request(server).delete('/users/ada_lovelace/follow').expect(401);
    await request(server).get('/users/me/followers').expect(401);
    await request(server).get('/users/me/following').expect(401);
  });

  test('Follow, duplicate follow, unfollow, and unfollow-when-not-following keep counts accurate', async () => {
    const server = app.getHttpServer();
    const { user: ada, token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { user: grace, token: graceToken } = authUser({ username: 'grace_hopper' });

    // Follow grace
    const followRes = await request(server)
      .post('/users/grace_hopper/follow')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    assert.equal(followRes.body.data.following, true);
    assert.equal(followRes.body.data.followersCount, 1);
    assert.equal(followRes.body.data.followingCount, 1);

    // Public profile reflects isFollowing = true & updated followersCount
    const profileAfterFollow = await request(server)
      .get('/users/grace_hopper')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(profileAfterFollow.body.data.isFollowing, true);
    assert.equal(profileAfterFollow.body.data.profile.followersCount, 1);

    // Follow grace a second time -> idempotent, count stays 1
    const dupFollowRes = await request(server)
      .post('/users/grace_hopper/follow')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(dupFollowRes.body.data.followersCount, 1);
    assert.equal(dupFollowRes.body.data.followingCount, 1);

    // Follow status check (grace follows nobody, ada follows grace)
    const statusForAda = await request(server)
      .get('/users/grace_hopper/follow-status')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(statusForAda.body.data.following, true);
    assert.equal(statusForAda.body.data.followedBy, false);
    assert.equal(statusForAda.body.data.isSelf, false);

    // Grace views her own status
    const statusForGrace = await request(server)
      .get('/users/grace_hopper/follow-status')
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    assert.equal(statusForGrace.body.data.isSelf, true);

    // Unfollow grace
    const unfollowRes = await request(server)
      .delete('/users/grace_hopper/follow')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(unfollowRes.body.data.following, false);
    assert.equal(unfollowRes.body.data.followersCount, 0);
    assert.equal(unfollowRes.body.data.followingCount, 0);

    // Unfollow again when not following -> graceful, counts never negative
    const secondUnfollow = await request(server)
      .delete('/users/grace_hopper/follow')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(secondUnfollow.body.data.followersCount, 0);
    assert.equal(secondUnfollow.body.data.followingCount, 0);

    assert.equal(prismaMock.users.find((u) => u.id === ada.id)!.followingCount, 0);
    assert.equal(prismaMock.users.find((u) => u.id === grace.id)!.followersCount, 0);
  });

  test('Self-follow and nonexistent user follow are rejected properly', async () => {
    const server = app.getHttpServer();
    const { token: adaToken } = authUser({ username: 'ada_lovelace' });

    const selfFollow = await request(server)
      .post('/users/ada_lovelace/follow')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(400);
    assert.equal(selfFollow.body.error.code, ApiErrorCode.CANNOT_FOLLOW_SELF);

    const missingFollow = await request(server)
      .post('/users/no_such_user/follow')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(404);
    assert.equal(missingFollow.body.error.code, ApiErrorCode.NOT_FOUND);
  });

  test('Concurrent follow requests increment counts exactly once', async () => {
    const server = app.getHttpServer();
    const { token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { user: target } = authUser({ username: 'alan_turing' });

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(server)
          .post('/users/alan_turing/follow')
          .set('Authorization', `Bearer ${adaToken}`),
      ),
    );

    for (const res of results) {
      assert.equal(res.status, 200);
      assert.equal(res.body.data.following, true);
    }

    const storedTarget = prismaMock.users.find((u) => u.id === target.id)!;
    assert.equal(storedTarget.followersCount, 1);
    assert.equal(prismaMock.follows.length, 1);
  });

  test('Followers and following cursor pagination and /users/me lists work without exposing private fields', async () => {
    const server = app.getHttpServer();
    const { token: targetToken } = authUser({ username: 'target_user', fullName: 'Target' });
    const f1 = authUser({ username: 'follower_1', bio: 'Bio 1' });
    const f2 = authUser({ username: 'follower_2', bio: 'Bio 2' });
    const f3 = authUser({ username: 'follower_3', bio: 'Bio 3' });

    // 3 users follow target_user; target_user follows f1 & f2
    await request(server)
      .post('/users/target_user/follow')
      .set('Authorization', `Bearer ${f1.token}`)
      .expect(200);
    await request(server)
      .post('/users/target_user/follow')
      .set('Authorization', `Bearer ${f2.token}`)
      .expect(200);
    await request(server)
      .post('/users/target_user/follow')
      .set('Authorization', `Bearer ${f3.token}`)
      .expect(200);
    await request(server)
      .post('/users/follower_1/follow')
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);
    await request(server)
      .post('/users/follower_2/follow')
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);

    // Followers page 1 (limit=2)
    const page1 = await request(server)
      .get('/users/target_user/followers?limit=2')
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);
    assert.equal(page1.body.data.items.length, 2);
    assert.equal(page1.body.data.hasMore, true);
    assert.ok(page1.body.data.nextCursor);
    assert.equal(page1.body.data.items[0].email, undefined);
    assert.equal(page1.body.data.items[0].phoneNumber, undefined);

    // Followers page 2
    const page2 = await request(server)
      .get(`/users/target_user/followers?limit=2&cursor=${page1.body.data.nextCursor}`)
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);
    assert.equal(page2.body.data.items.length, 1);
    assert.equal(page2.body.data.hasMore, false);
    assert.equal(page2.body.data.nextCursor, null);

    // Following page 1 (limit=1) + page 2
    const following1 = await request(server)
      .get('/users/me/following?limit=1')
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);
    assert.equal(following1.body.data.items.length, 1);
    assert.equal(following1.body.data.hasMore, true);
    assert.equal(following1.body.data.items[0].isFollowing, true);

    const following2 = await request(server)
      .get(`/users/me/following?limit=1&cursor=${following1.body.data.nextCursor}`)
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);
    assert.equal(following2.body.data.items.length, 1);
    assert.equal(following2.body.data.hasMore, false);

    // /users/me/followers
    const myFollowers = await request(server)
      .get('/users/me/followers')
      .set('Authorization', `Bearer ${targetToken}`)
      .expect(200);
    assert.equal(myFollowers.body.data.items.length, 3);
  });
}
