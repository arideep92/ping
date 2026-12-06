import { Test } from '@nestjs/testing';
import type {
  Bookmark,
  Post,
  PostLike,
  PostReply,
  PostRepost,
  Session,
  User,
} from '@ping/database';
import { ApiErrorCode, type NotificationEventPayload } from '@ping/shared';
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
import { InteractionEventsService } from '../notifications/interaction-events.service';
import { PrismaService } from '../prisma/prisma.service';

class InteractionsPrismaMock {
  users: User[] = [];
  sessions: Session[] = [];
  posts: Post[] = [];
  likes: PostLike[] = [];
  reposts: PostRepost[] = [];
  bookmarks: Bookmark[] = [];
  replies: PostReply[] = [];
  private seq = 0;

  reset(): void {
    this.users = [];
    this.sessions = [];
    this.posts = [];
    this.likes = [];
    this.reposts = [];
    this.bookmarks = [];
    this.replies = [];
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

  seedPost(authorId: string, content = 'Sample post'): Post {
    this.seq += 1;
    const now = new Date(Date.now() + this.seq);
    const post: Post = {
      id: `post_${this.seq}`,
      authorId,
      content,
      likesCount: 0,
      repliesCount: 0,
      repostsCount: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.posts.push(post);
    return { ...post };
  }

  private formatPost(post: Post): Record<string, unknown> {
    const author = this.users.find((u) => u.id === post.authorId)!;
    return {
      id: post.id,
      authorId: post.authorId,
      content: post.content,
      likesCount: post.likesCount,
      repliesCount: post.repliesCount,
      repostsCount: post.repostsCount,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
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

  private formatReply(reply: PostReply): Record<string, unknown> {
    const author = this.users.find((u) => u.id === reply.authorId)!;
    return {
      id: reply.id,
      postId: reply.postId,
      parentReplyId: reply.parentReplyId,
      authorId: reply.authorId,
      content: reply.content,
      createdAt: reply.createdAt,
      updatedAt: reply.updatedAt,
      author: {
        id: author.id,
        fullName: author.fullName,
        username: author.username,
        avatarUrl: author.avatarUrl,
      },
    };
  }

  post = {
    findFirst: async (args: { where: { id?: string; deletedAt?: null } }): Promise<Post | null> => {
      return (
        this.posts.find(
          (p) =>
            (args.where.id === undefined || p.id === args.where.id) &&
            (args.where.deletedAt === undefined || p.deletedAt === args.where.deletedAt),
        ) ?? null
      );
    },
    findUnique: async (args: { where: { id: string } }): Promise<Post | null> => {
      return this.posts.find((p) => p.id === args.where.id) ?? null;
    },
    update: async (args: {
      where: { id: string };
      data: {
        likesCount?: { increment?: number };
        repostsCount?: { increment?: number };
        repliesCount?: { increment?: number };
      };
    }): Promise<Post> => {
      const idx = this.posts.findIndex((p) => p.id === args.where.id);
      if (idx === -1) throw new Error('Post not found');
      const cur = this.posts[idx]!;
      const updated: Post = {
        ...cur,
        likesCount: cur.likesCount + (args.data.likesCount?.increment ?? 0),
        repostsCount: cur.repostsCount + (args.data.repostsCount?.increment ?? 0),
        repliesCount: cur.repliesCount + (args.data.repliesCount?.increment ?? 0),
      };
      this.posts[idx] = updated;
      return { ...updated };
    },
    updateMany: async (args: {
      where: {
        id: string;
        likesCount?: { gt: number };
        repostsCount?: { gt: number };
        repliesCount?: { gt: number };
      };
      data: {
        likesCount?: { decrement?: number };
        repostsCount?: { decrement?: number };
        repliesCount?: { decrement?: number };
      };
    }): Promise<{ count: number }> => {
      let count = 0;
      this.posts = this.posts.map((p) => {
        if (p.id !== args.where.id) return p;
        if (args.where.likesCount && p.likesCount <= args.where.likesCount.gt) return p;
        if (args.where.repostsCount && p.repostsCount <= args.where.repostsCount.gt) return p;
        if (args.where.repliesCount && p.repliesCount <= args.where.repliesCount.gt) return p;
        count += 1;
        return {
          ...p,
          likesCount: Math.max(0, p.likesCount - (args.data.likesCount?.decrement ?? 0)),
          repostsCount: Math.max(0, p.repostsCount - (args.data.repostsCount?.decrement ?? 0)),
          repliesCount: Math.max(0, p.repliesCount - (args.data.repliesCount?.decrement ?? 0)),
        };
      });
      return { count };
    },
  };

  postLike = {
    createMany: async (args: {
      data: Array<{ userId: string; postId: string }>;
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const item of args.data) {
        if (!this.likes.some((l) => l.userId === item.userId && l.postId === item.postId)) {
          this.likes.push({ id: randomUUID(), ...item, createdAt: new Date() });
          count += 1;
        }
      }
      return { count };
    },
    deleteMany: async (args: {
      where: { userId: string; postId: string };
    }): Promise<{ count: number }> => {
      const before = this.likes.length;
      this.likes = this.likes.filter(
        (l) => !(l.userId === args.where.userId && l.postId === args.where.postId),
      );
      return { count: before - this.likes.length };
    },
    findUnique: async (args: {
      where: { userId_postId: { userId: string; postId: string } };
    }): Promise<PostLike | null> => {
      return (
        this.likes.find(
          (l) =>
            l.userId === args.where.userId_postId.userId &&
            l.postId === args.where.userId_postId.postId,
        ) ?? null
      );
    },
    findMany: async (args: {
      where: { userId: string; postId: { in: string[] } };
    }): Promise<Array<{ postId: string }>> => {
      return this.likes
        .filter((l) => l.userId === args.where.userId && args.where.postId.in.includes(l.postId))
        .map((l) => ({ postId: l.postId }));
    },
  };

  postRepost = {
    createMany: async (args: {
      data: Array<{ userId: string; postId: string }>;
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const item of args.data) {
        if (!this.reposts.some((r) => r.userId === item.userId && r.postId === item.postId)) {
          this.reposts.push({ id: randomUUID(), ...item, createdAt: new Date() });
          count += 1;
        }
      }
      return { count };
    },
    deleteMany: async (args: {
      where: { userId: string; postId: string };
    }): Promise<{ count: number }> => {
      const before = this.reposts.length;
      this.reposts = this.reposts.filter(
        (r) => !(r.userId === args.where.userId && r.postId === args.where.postId),
      );
      return { count: before - this.reposts.length };
    },
    findUnique: async (args: {
      where: { userId_postId: { userId: string; postId: string } };
    }): Promise<PostRepost | null> => {
      return (
        this.reposts.find(
          (r) =>
            r.userId === args.where.userId_postId.userId &&
            r.postId === args.where.userId_postId.postId,
        ) ?? null
      );
    },
    findMany: async (args: {
      where: { userId: string; postId: { in: string[] } };
    }): Promise<Array<{ postId: string }>> => {
      return this.reposts
        .filter((r) => r.userId === args.where.userId && args.where.postId.in.includes(r.postId))
        .map((r) => ({ postId: r.postId }));
    },
  };

  bookmark = {
    createMany: async (args: {
      data: Array<{ userId: string; postId: string }>;
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const item of args.data) {
        if (!this.bookmarks.some((b) => b.userId === item.userId && b.postId === item.postId)) {
          this.seq += 1;
          this.bookmarks.push({
            id: `bm_${this.seq}`,
            ...item,
            createdAt: new Date(Date.now() + this.seq),
          });
          count += 1;
        }
      }
      return { count };
    },
    deleteMany: async (args: {
      where: { userId: string; postId: string };
    }): Promise<{ count: number }> => {
      const before = this.bookmarks.length;
      this.bookmarks = this.bookmarks.filter(
        (b) => !(b.userId === args.where.userId && b.postId === args.where.postId),
      );
      return { count: before - this.bookmarks.length };
    },
    findMany: async (args: {
      where: { userId: string; postId?: { in: string[] }; post?: { deletedAt: null } };
      take?: number;
      cursor?: { id: string };
      skip?: number;
      select?: { id?: boolean; post?: unknown; postId?: boolean };
    }): Promise<Array<Record<string, unknown>>> => {
      if (args.where.postId) {
        return this.bookmarks
          .filter((b) => b.userId === args.where.userId && args.where.postId!.in.includes(b.postId))
          .map((b) => ({ postId: b.postId }));
      }

      let matches = this.bookmarks.filter((b) => {
        if (b.userId !== args.where.userId) return false;
        const p = this.posts.find((x) => x.id === b.postId);
        return Boolean(p && p.deletedAt === null);
      });

      matches = [...matches].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

      if (args.cursor) {
        const idx = matches.findIndex((b) => b.id === args.cursor!.id);
        if (idx !== -1) matches = matches.slice(idx + (args.skip ?? 0));
      }
      if (args.take !== undefined) matches = matches.slice(0, args.take);

      return matches.map((b) => ({
        id: b.id,
        post: this.formatPost(this.posts.find((p) => p.id === b.postId)!),
      }));
    },
  };

  postReply = {
    create: async (args: {
      data: { authorId: string; postId: string; parentReplyId: string | null; content: string };
    }): Promise<Record<string, unknown>> => {
      this.seq += 1;
      const now = new Date(Date.now() + this.seq);
      const reply: PostReply = {
        id: `reply_${this.seq}`,
        authorId: args.data.authorId,
        postId: args.data.postId,
        parentReplyId: args.data.parentReplyId,
        content: args.data.content,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      this.replies.push(reply);
      return this.formatReply(reply);
    },
    findFirst: async (args: {
      where: { id?: string; deletedAt?: null; post?: { deletedAt: null } };
      select?: Record<string, unknown>;
    }): Promise<Record<string, unknown> | null> => {
      const found = this.replies.find((r) => {
        if (args.where.id && r.id !== args.where.id) return false;
        if (args.where.deletedAt !== undefined && r.deletedAt !== args.where.deletedAt)
          return false;
        if (args.where.post) {
          const p = this.posts.find((x) => x.id === r.postId);
          if (!p || p.deletedAt !== null) return false;
        }
        return true;
      });
      if (!found) return null;
      if (args.select && 'post' in args.select) {
        const p = this.posts.find((x) => x.id === found.postId)!;
        return {
          id: found.id,
          postId: found.postId,
          authorId: found.authorId,
          post: { authorId: p.authorId },
        };
      }
      if (args.select && 'authorId' in args.select && !('content' in args.select)) {
        return { id: found.id, authorId: found.authorId, postId: found.postId };
      }
      return this.formatReply(found);
    },
    findMany: async (args: {
      where: {
        postId?: string;
        parentReplyId?: { in: string[] };
        deletedAt?: null;
      };
      take?: number;
      cursor?: { id: string };
      skip?: number;
    }): Promise<Array<Record<string, unknown>>> => {
      if (args.where.parentReplyId) {
        return this.replies
          .filter(
            (r) =>
              r.deletedAt === null &&
              r.parentReplyId !== null &&
              args.where.parentReplyId!.in.includes(r.parentReplyId),
          )
          .map((r) => ({ parentReplyId: r.parentReplyId }));
      }

      let matches = this.replies.filter(
        (r) => r.postId === args.where.postId && r.deletedAt === null,
      );
      matches = [...matches].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

      if (args.cursor) {
        const idx = matches.findIndex((r) => r.id === args.cursor!.id);
        if (idx !== -1) matches = matches.slice(idx + (args.skip ?? 0));
      }
      if (args.take !== undefined) matches = matches.slice(0, args.take);
      return matches.map((r) => this.formatReply(r));
    },
    updateMany: async (args: {
      where: { id: string; authorId: string; deletedAt: null };
      data: { deletedAt: Date };
    }): Promise<{ count: number }> => {
      let count = 0;
      this.replies = this.replies.map((r) => {
        if (r.id === args.where.id && r.authorId === args.where.authorId && r.deletedAt === null) {
          count += 1;
          return { ...r, deletedAt: args.data.deletedAt };
        }
        return r;
      });
      return { count };
    },
  };

  session = {
    findUnique: async (args: {
      where: { tokenHash: string };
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
      type: 'LIKE',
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

runInteractionsTests();

function runInteractionsTests(): void {
  const prismaMock = new InteractionsPrismaMock();
  const crypto = new CryptoService();
  const emittedEvents: NotificationEventPayload[] = [];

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

    const eventsService = moduleRef.get(InteractionEventsService);
    eventsService.onInteraction((ev) => {
      emittedEvents.push(ev);
    });
  });

  beforeEach(() => {
    prismaMock.reset();
    emittedEvents.length = 0;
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

  test('Likes: like, duplicate, concurrent, unlike, nonexistent post, and notification skip for self', async () => {
    const server = app.getHttpServer();
    const { user: ada, token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { token: graceToken } = authUser({ username: 'grace_hopper' });
    const post = prismaMock.seedPost(ada.id, 'Hello world');

    // Unauthenticated rejected
    await request(server).post(`/posts/${post.id}/like`).expect(401);

    // Nonexistent post
    await request(server)
      .post('/posts/missing_id/like')
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(404);

    // Concurrent likes by Grace -> increments exactly once and emits 1 notification
    const concurrent = await Promise.all(
      Array.from({ length: 4 }, () =>
        request(server).post(`/posts/${post.id}/like`).set('Authorization', `Bearer ${graceToken}`),
      ),
    );
    for (const res of concurrent) {
      assert.equal(res.status, 200);
      assert.equal(res.body.data.liked, true);
      assert.equal(res.body.data.likesCount, 1);
    }
    assert.equal(emittedEvents.length, 1);
    assert.equal(emittedEvents[0]!.type, 'POST_LIKED');

    // Self-like increments count but does NOT emit notification
    await request(server)
      .post(`/posts/${post.id}/like`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(emittedEvents.length, 1);

    // Like status
    const statusRes = await request(server)
      .get(`/posts/${post.id}/like-status`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    assert.equal(statusRes.body.data.liked, true);
    assert.equal(statusRes.body.data.likesCount, 2);

    // Unlike
    const unlikeRes = await request(server)
      .delete(`/posts/${post.id}/like`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    assert.equal(unlikeRes.body.data.liked, false);
    assert.equal(unlikeRes.body.data.likesCount, 1);
  });

  test('Replies: create, validation, nested reply, pagination, owner-only delete, and counts', async () => {
    const server = app.getHttpServer();
    const { user: ada, token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { token: graceToken } = authUser({ username: 'grace_hopper' });
    const post = prismaMock.seedPost(ada.id, 'Main post');

    // Reject empty and over-limit
    await request(server)
      .post(`/posts/${post.id}/replies`)
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ content: '   ' })
      .expect(400);

    await request(server)
      .post(`/posts/${post.id}/replies`)
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ content: 'a'.repeat(281) })
      .expect(400);

    // Create parent reply
    const r1 = await request(server)
      .post(`/posts/${post.id}/replies`)
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ content: 'Great insight!' })
      .expect(201);
    assert.equal(r1.body.data.postRepliesCount, 1);
    const parentReplyId = r1.body.data.reply.id as string;

    // Reply to reply
    const r2 = await request(server)
      .post(`/replies/${parentReplyId}/replies`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ content: 'Thank you Grace!' })
      .expect(201);
    assert.equal(r2.body.data.reply.parentReplyId, parentReplyId);
    assert.equal(r2.body.data.postRepliesCount, 2);

    // Pagination on GET /posts/:id/replies
    const page1 = await request(server).get(`/posts/${post.id}/replies?limit=1`).expect(200);
    assert.equal(page1.body.data.items.length, 1);
    assert.equal(page1.body.data.hasMore, true);
    assert.equal(page1.body.data.items[0].repliesCount, 1);

    const page2 = await request(server)
      .get(`/posts/${post.id}/replies?limit=1&cursor=${page1.body.data.nextCursor}`)
      .expect(200);
    assert.equal(page2.body.data.items.length, 1);
    assert.equal(page2.body.data.hasMore, false);

    // Non-owner cannot delete reply
    const forbidDel = await request(server)
      .delete(`/replies/${parentReplyId}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(403);
    assert.equal(forbidDel.body.error.code, ApiErrorCode.FORBIDDEN);

    // Owner deletes reply
    const delRes = await request(server)
      .delete(`/replies/${parentReplyId}`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    assert.equal(delRes.body.data.deleted, true);
    assert.equal(delRes.body.data.postRepliesCount, 1);
  });

  test('Reposts: repost, duplicate/concurrent, undo, and accurate counts', async () => {
    const server = app.getHttpServer();
    const { user: ada } = authUser({ username: 'ada_lovelace' });
    const { token: graceToken } = authUser({ username: 'grace_hopper' });
    const post = prismaMock.seedPost(ada.id, 'Shareable post');

    const concurrent = await Promise.all(
      Array.from({ length: 3 }, () =>
        request(server)
          .post(`/posts/${post.id}/repost`)
          .set('Authorization', `Bearer ${graceToken}`),
      ),
    );
    for (const res of concurrent) {
      assert.equal(res.status, 200);
      assert.equal(res.body.data.reposted, true);
      assert.equal(res.body.data.repostsCount, 1);
    }

    const undoRes = await request(server)
      .delete(`/posts/${post.id}/repost`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    assert.equal(undoRes.body.data.reposted, false);
    assert.equal(undoRes.body.data.repostsCount, 0);
  });

  test('Bookmarks: bookmark, duplicate, remove, and private per-user isolation', async () => {
    const server = app.getHttpServer();
    const { user: ada, token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { token: graceToken } = authUser({ username: 'grace_hopper' });
    const post = prismaMock.seedPost(ada.id, 'Saved note');

    await request(server).get('/bookmarks').expect(401);

    // Grace bookmarks post twice -> idempotent
    await request(server)
      .post(`/posts/${post.id}/bookmark`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    await request(server)
      .post(`/posts/${post.id}/bookmark`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);

    // Grace sees it; Ada's private bookmarks remain empty
    const graceBookmarks = await request(server)
      .get('/bookmarks')
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    assert.equal(graceBookmarks.body.data.items.length, 1);
    assert.equal(graceBookmarks.body.data.items[0].isBookmarked, true);

    const adaBookmarks = await request(server)
      .get('/bookmarks')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(adaBookmarks.body.data.items.length, 0);

    // Remove bookmark
    await request(server)
      .delete(`/posts/${post.id}/bookmark`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);

    const afterRemove = await request(server)
      .get('/bookmarks')
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(200);
    assert.equal(afterRemove.body.data.items.length, 0);
  });
}
