import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Post, Session, User } from '@ping/database';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AuthGuard } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { CryptoService } from '../auth/crypto.service';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { EmailService } from '../email/email.service';
import { PostsService } from '../posts/posts.service';
import { PrismaService } from '../prisma/prisma.service';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

class SearchPrismaMock {
  users: User[] = [];
  sessions: Session[] = [];
  posts: Post[] = [];
  follows: Array<{ followerId: string; followingId: string }> = [];
  seq = 0;

  reset(): void {
    this.users = [];
    this.sessions = [];
    this.posts = [];
    this.follows = [];
    this.seq = 0;
  }

  seedUser(overrides: Partial<User> = {}): User {
    this.seq += 1;
    const now = new Date();
    const user: User = {
      id: overrides.id ?? randomUUID(),
      fullName: overrides.fullName ?? `User ${this.seq}`,
      username: overrides.username ?? `user_${this.seq}`,
      email: overrides.email ?? `user_${this.seq}@example.com`,
      phoneNumber: '+14155550100',
      phoneCountryCode: '+1',
      passwordHash: 'hash',
      isEmailVerified: overrides.isEmailVerified ?? true,
      isPhoneVerified: false,
      emailVerifiedAt: now,
      phoneVerifiedAt: null,
      tokenVersion: 0,
      bio: overrides.bio ?? null,
      avatarUrl: null,
      avatarFileId: null,
      coverImageUrl: null,
      coverImageFileId: null,
      followersCount: overrides.followersCount ?? 0,
      followingCount: overrides.followingCount ?? 0,
      postsCount: overrides.postsCount ?? 0,
      profileCompleted: true,
      createdAt: now,
      updatedAt: now,
    };
    this.users.push(user);
    return user;
  }

  seedSession(userId: string, tokenHash: string): void {
    const now = new Date();
    this.sessions.push({
      id: randomUUID(),
      userId,
      tokenHash,
      clientType: 'MOBILE',
      ipAddress: null,
      userAgent: null,
      expiresAt: new Date(now.getTime() + 86400000),
      revokedAt: null,
      lastUsedAt: now,
      createdAt: now,
    });
  }

  seedPost(authorId: string, content: string, overrides: Partial<Post> = {}): Post {
    this.seq += 1;
    const now = overrides.createdAt ?? new Date(Date.now() + this.seq);
    const post: Post = {
      id: overrides.id ?? `post_${this.seq}`,
      authorId,
      content,
      likesCount: overrides.likesCount ?? 0,
      repliesCount: overrides.repliesCount ?? 0,
      repostsCount: overrides.repostsCount ?? 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: overrides.deletedAt ?? null,
    };
    this.posts.push(post);
    return post;
  }

  private formatPost(p: Post): Record<string, unknown> {
    const author = this.users.find((u) => u.id === p.authorId)!;
    return {
      ...p,
      author: {
        id: author.id,
        fullName: author.fullName,
        username: author.username,
        avatarUrl: author.avatarUrl,
      },
      media: [],
      attachments: [],
      linkPreview: null,
    };
  }

  user = {
    findMany: async (args: {
      where: {
        isEmailVerified?: boolean;
        OR?: Array<{
          username?: { contains: string };
          fullName?: { contains: string };
        }>;
      };
      take?: number;
      cursor?: { id: string };
      skip?: number;
    }): Promise<User[]> => {
      let matches = this.users.filter((u) => {
        if (
          args.where.isEmailVerified !== undefined &&
          u.isEmailVerified !== args.where.isEmailVerified
        ) {
          return false;
        }
        if (args.where.OR) {
          return args.where.OR.some((branch) => {
            if (branch.username?.contains) {
              return u.username.toLowerCase().includes(branch.username.contains.toLowerCase());
            }
            if (branch.fullName?.contains) {
              return u.fullName.toLowerCase().includes(branch.fullName.contains.toLowerCase());
            }
            return false;
          });
        }
        return true;
      });
      matches = [...matches].sort((a, b) =>
        b.followersCount !== a.followersCount
          ? b.followersCount - a.followersCount
          : a.id.localeCompare(b.id),
      );
      if (args.cursor?.id) {
        const idx = matches.findIndex((u) => u.id === args.cursor!.id);
        if (idx !== -1) matches = matches.slice(idx + (args.skip ?? 0));
      }
      if (args.take !== undefined) matches = matches.slice(0, args.take);
      return matches;
    },
  };

  post = {
    findMany: async (args: {
      where: {
        deletedAt?: null;
        author?: { isEmailVerified?: boolean };
        content?: { contains: string };
        OR?: Array<{
          content?: { contains: string };
          author?: {
            username?: { contains: string };
            fullName?: { contains: string };
          };
        }>;
      };
      take?: number;
      cursor?: { id: string };
      skip?: number;
    }): Promise<Array<Record<string, unknown>>> => {
      let matches = this.posts.filter((p) => {
        if (args.where.deletedAt !== undefined && p.deletedAt !== args.where.deletedAt) {
          return false;
        }
        const author = this.users.find((u) => u.id === p.authorId);
        if (
          args.where.author?.isEmailVerified !== undefined &&
          author?.isEmailVerified !== args.where.author.isEmailVerified
        ) {
          return false;
        }
        if (args.where.content?.contains) {
          if (!p.content.toLowerCase().includes(args.where.content.contains.toLowerCase())) {
            return false;
          }
        }
        if (args.where.OR) {
          const anyMatch = args.where.OR.some((branch) => {
            if (branch.content?.contains) {
              return p.content.toLowerCase().includes(branch.content.contains.toLowerCase());
            }
            if (branch.author?.username?.contains && author) {
              return author.username
                .toLowerCase()
                .includes(branch.author.username.contains.toLowerCase());
            }
            if (branch.author?.fullName?.contains && author) {
              return author.fullName
                .toLowerCase()
                .includes(branch.author.fullName.contains.toLowerCase());
            }
            return false;
          });
          if (!anyMatch) return false;
        }
        return true;
      });

      matches = [...matches].sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      });

      if (args.cursor?.id) {
        const idx = matches.findIndex((p) => p.id === args.cursor!.id);
        if (idx !== -1) matches = matches.slice(idx + (args.skip ?? 0));
      }
      if (args.take !== undefined) matches = matches.slice(0, args.take);
      return matches.map((p) => this.formatPost(p));
    },
  };

  session = {
    findUnique: async (args: {
      where: { tokenHash: string };
    }): Promise<(Session & { user: User }) | null> => {
      const s = this.sessions.find((x) => x.tokenHash === args.where.tokenHash);
      if (!s) return null;
      const u = this.users.find((x) => x.id === s.userId);
      return u ? { ...s, user: { ...u } } : null;
    },
    update: async (args: { where: { id: string }; data: Partial<Session> }): Promise<Session> => {
      const idx = this.sessions.findIndex((s) => s.id === args.where.id);
      this.sessions[idx] = { ...this.sessions[idx]!, ...args.data };
      return this.sessions[idx]!;
    },
  };

  follow = {
    findMany: async (args: {
      where: { followerId: string; followingId: { in: string[] } };
    }): Promise<Array<{ followingId: string }>> => {
      return this.follows.filter(
        (f) =>
          f.followerId === args.where.followerId &&
          args.where.followingId.in.includes(f.followingId),
      );
    },
  };

  postLike = { findMany: async () => [] };
  postRepost = { findMany: async () => [] };
  bookmark = { findMany: async () => [] };
}

void (async () => {
  let app: INestApplication;
  const prismaMock = new SearchPrismaMock();
  const crypto = new CryptoService();

  before(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SearchController],
      providers: [
        SearchService,
        PostsService,
        AuthService,
        AuthGuard,
        RateLimitGuard,
        { provide: CryptoService, useValue: crypto },
        { provide: EmailService, useValue: { sendOtpEmail: async () => true } },
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  after(async () => {
    await app.close();
  });

  beforeEach(() => {
    prismaMock.reset();
  });

  void test('Search supports #tags, @mentions/users, posts cursor pagination, and trending-tags', async () => {
    const server = app.getHttpServer();
    const ada = prismaMock.seedUser({
      username: 'ada_lovelace',
      fullName: 'Ada Lovelace',
      followersCount: 12,
    });
    const bob = prismaMock.seedUser({
      username: 'bob_builder',
      fullName: 'Bob Builder',
      followersCount: 5,
    });
    const unverified = prismaMock.seedUser({
      username: 'hidden_user',
      isEmailVerified: false,
    });

    const viewerToken = 'search-viewer-token';
    prismaMock.seedSession(bob.id, crypto.hashSessionToken(viewerToken));
    prismaMock.follows.push({ followerId: bob.id, followingId: ada.id });

    prismaMock.seedPost(ada.id, 'Shipping #Ping mobile today! #TypeScript');
    prismaMock.seedPost(bob.id, 'Testing #pingpong should not match exact tag query');
    prismaMock.seedPost(ada.id, 'Second #Ping update with @bob_builder');
    prismaMock.seedPost(ada.id, 'Deleted #Ping post', { deletedAt: new Date() });
    prismaMock.seedPost(unverified.id, 'Unverified #Ping post');

    // Auto-switch to tags when q starts with #
    const tagRes = await request(server)
      .get('/search?q=%23Ping&type=posts')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);
    assert.equal(tagRes.body.data.type, 'tags');
    assert.equal(tagRes.body.data.posts.length, 2);
    assert.ok(
      (tagRes.body.data.posts as Array<{ content: string }>).every(
        (p) => !p.content.includes('#pingpong') && !p.content.includes('Deleted'),
      ),
    );

    // Search users with @ prefix and verify isFollowing
    const usersRes = await request(server)
      .get('/search?q=%40ada&type=users')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);
    assert.equal(usersRes.body.data.users.length, 1);
    assert.equal(usersRes.body.data.users[0].username, 'ada_lovelace');
    assert.equal(usersRes.body.data.users[0].isFollowing, true);

    // Posts search with cursor pagination (limit=1)
    const page1 = await request(server).get('/search?q=Ping&type=posts&limit=1').expect(200);
    assert.equal(page1.body.data.posts.length, 1);
    assert.equal(page1.body.data.hasMore, true);
    const page2 = await request(server)
      .get(
        `/search?q=Ping&type=posts&limit=1&cursor=${encodeURIComponent(page1.body.data.nextCursor)}`,
      )
      .expect(200);
    assert.equal(page2.body.data.posts.length, 1);
    assert.notEqual(page1.body.data.posts[0].id, page2.body.data.posts[0].id);

    // Trending tags with prefix filter
    const trendingRes = await request(server)
      .get('/search/trending-tags?prefix=p&limit=5')
      .expect(200);
    assert.equal(trendingRes.body.data.items[0].tag, 'ping');
    assert.equal(trendingRes.body.data.items[0].count, 2);
  });
})();
