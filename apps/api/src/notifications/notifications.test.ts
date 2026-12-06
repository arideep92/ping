import { Test } from '@nestjs/testing';
import type {
  Follow,
  Notification,
  NotificationPreference,
  NotificationType,
  Post,
  PostLike,
  PostReply,
  PostRepost,
  Session,
  User,
} from '@ping/database';
import { ApiErrorCode } from '@ping/shared';
import cookieParser from 'cookie-parser';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before, beforeEach } from 'node:test';
import 'reflect-metadata';
import { io as ioClient, type Socket } from 'socket.io-client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { CryptoService } from '../auth/crypto.service';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

class NotificationsPrismaMock {
  users: User[] = [];
  sessions: Session[] = [];
  follows: Follow[] = [];
  posts: Post[] = [];
  likes: PostLike[] = [];
  reposts: PostRepost[] = [];
  replies: PostReply[] = [];
  notifications: Notification[] = [];
  preferences: NotificationPreference[] = [];
  private seq = 0;

  reset(): void {
    this.users = [];
    this.sessions = [];
    this.follows = [];
    this.posts = [];
    this.likes = [];
    this.reposts = [];
    this.replies = [];
    this.notifications = [];
    this.preferences = [];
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

  seedPost(authorId: string, content = 'Hello Ping'): Post {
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

  private formatNotification(n: Notification): Record<string, unknown> {
    const actor = this.users.find((u) => u.id === n.actorId)!;
    const post = n.postId ? (this.posts.find((p) => p.id === n.postId) ?? null) : null;
    const reply = n.replyId ? (this.replies.find((r) => r.id === n.replyId) ?? null) : null;
    return {
      id: n.id,
      type: n.type,
      isRead: n.isRead,
      createdAt: n.createdAt,
      readAt: n.readAt,
      actor: {
        id: actor.id,
        fullName: actor.fullName,
        username: actor.username,
        avatarUrl: actor.avatarUrl,
      },
      post: post ? { id: post.id, content: post.content, deletedAt: post.deletedAt } : null,
      reply: reply ? { id: reply.id, content: reply.content, deletedAt: reply.deletedAt } : null,
    };
  }

  user = {
    findFirst: async (args: {
      where: { username?: string; isEmailVerified?: boolean };
    }): Promise<User | null> => {
      return (
        this.users.find(
          (u) =>
            (args.where.username === undefined || u.username === args.where.username) &&
            (args.where.isEmailVerified === undefined ||
              u.isEmailVerified === args.where.isEmailVerified),
        ) ?? null
      );
    },
    findUnique: async (args: { where: { id: string } }): Promise<User | null> => {
      return this.users.find((u) => u.id === args.where.id) ?? null;
    },
    update: async (args: {
      where: { id: string };
      data: { followersCount?: { increment?: number }; followingCount?: { increment?: number } };
    }): Promise<User> => {
      const idx = this.users.findIndex((u) => u.id === args.where.id);
      if (idx === -1) throw new Error('User not found');
      const cur = this.users[idx]!;
      const updated: User = {
        ...cur,
        followersCount: cur.followersCount + (args.data.followersCount?.increment ?? 0),
        followingCount: cur.followingCount + (args.data.followingCount?.increment ?? 0),
      };
      this.users[idx] = updated;
      return { ...updated };
    },
  };

  follow = {
    createMany: async (args: {
      data: Array<{ followerId: string; followingId: string }>;
    }): Promise<{ count: number }> => {
      let count = 0;
      for (const item of args.data) {
        if (
          !this.follows.some(
            (f) => f.followerId === item.followerId && f.followingId === item.followingId,
          )
        ) {
          this.follows.push({ id: randomUUID(), ...item, createdAt: new Date() });
          count += 1;
        }
      }
      return { count };
    },
  };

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
      const author = this.users.find((u) => u.id === reply.authorId)!;
      return {
        ...reply,
        author: {
          id: author.id,
          fullName: author.fullName,
          username: author.username,
          avatarUrl: author.avatarUrl,
        },
      };
    },
    findFirst: async (args: {
      where: { id?: string; deletedAt?: null };
    }): Promise<Record<string, unknown> | null> => {
      const found = this.replies.find(
        (r) =>
          (args.where.id === undefined || r.id === args.where.id) &&
          (args.where.deletedAt === undefined || r.deletedAt === args.where.deletedAt),
      );
      if (!found) return null;
      const p = this.posts.find((x) => x.id === found.postId)!;
      return { ...found, post: { authorId: p.authorId } };
    },
    findMany: async (): Promise<Array<{ parentReplyId: string | null }>> => [],
  };

  notification = {
    create: async (args: {
      data: {
        recipientId: string;
        actorId: string;
        type: NotificationType;
        postId: string | null;
        replyId: string | null;
      };
    }): Promise<Record<string, unknown>> => {
      this.seq += 1;
      const item: Notification = {
        id: `notif_${this.seq}`,
        recipientId: args.data.recipientId,
        actorId: args.data.actorId,
        type: args.data.type,
        postId: args.data.postId,
        replyId: args.data.replyId,
        isRead: false,
        createdAt: new Date(Date.now() + this.seq),
        readAt: null,
      };
      this.notifications.push(item);
      return this.formatNotification(item);
    },
    findMany: async (args: {
      where: { recipientId: string };
      take?: number;
      cursor?: { id: string };
      skip?: number;
    }): Promise<Array<Record<string, unknown>>> => {
      let matches = this.notifications.filter((n) => n.recipientId === args.where.recipientId);
      matches = [...matches].sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      });
      if (args.cursor) {
        const idx = matches.findIndex((n) => n.id === args.cursor!.id);
        if (idx !== -1) matches = matches.slice(idx + (args.skip ?? 0));
      }
      if (args.take !== undefined) matches = matches.slice(0, args.take);
      return matches.map((n) => this.formatNotification(n));
    },
    count: async (args: { where: { recipientId: string; isRead?: boolean } }): Promise<number> => {
      return this.notifications.filter(
        (n) =>
          n.recipientId === args.where.recipientId &&
          (args.where.isRead === undefined || n.isRead === args.where.isRead),
      ).length;
    },
    findUnique: async (args: { where: { id: string } }): Promise<Notification | null> => {
      return this.notifications.find((n) => n.id === args.where.id) ?? null;
    },
    findFirst: async (args: {
      where: {
        recipientId: string;
        actorId: string;
        type: NotificationType;
        postId: string | null;
      };
    }): Promise<{ id: string } | null> => {
      const found = this.notifications.find(
        (n) =>
          n.recipientId === args.where.recipientId &&
          n.actorId === args.where.actorId &&
          n.type === args.where.type &&
          n.postId === args.where.postId,
      );
      return found ? { id: found.id } : null;
    },
    update: async (args: {
      where: { id: string };
      data: { isRead?: boolean; readAt?: Date | null; createdAt?: Date };
      select?: Record<string, unknown>;
    }): Promise<Record<string, unknown>> => {
      const idx = this.notifications.findIndex((n) => n.id === args.where.id);
      if (idx === -1) throw new Error('Not found');
      const updated = { ...this.notifications[idx]!, ...args.data };
      this.notifications[idx] = updated;
      return args.select ? this.formatNotification(updated) : { ...updated };
    },
    updateMany: async (args: {
      where: { recipientId: string; isRead: boolean };
      data: { isRead: boolean; readAt: Date };
    }): Promise<{ count: number }> => {
      let count = 0;
      this.notifications = this.notifications.map((n) => {
        if (n.recipientId === args.where.recipientId && n.isRead === args.where.isRead) {
          count += 1;
          return { ...n, ...args.data };
        }
        return n;
      });
      return { count };
    },
    delete: async (args: { where: { id: string } }): Promise<Notification> => {
      const idx = this.notifications.findIndex((n) => n.id === args.where.id);
      if (idx === -1) throw new Error('Not found');
      const [removed] = this.notifications.splice(idx, 1);
      return removed!;
    },
    deleteMany: async (args: { where: { recipientId: string } }): Promise<{ count: number }> => {
      const before = this.notifications.length;
      this.notifications = this.notifications.filter(
        (n) => n.recipientId !== args.where.recipientId,
      );
      return { count: before - this.notifications.length };
    },
  };

  notificationPreference = {
    findUnique: async (args: {
      where: { userId: string };
    }): Promise<NotificationPreference | null> => {
      return this.preferences.find((p) => p.userId === args.where.userId) ?? null;
    },
    upsert: async (args: {
      where: { userId: string };
      create: {
        userId: string;
        likes: boolean;
        replies: boolean;
        reposts: boolean;
        follows: boolean;
      };
      update: Partial<NotificationPreference>;
    }): Promise<NotificationPreference> => {
      const idx = this.preferences.findIndex((p) => p.userId === args.where.userId);
      const now = new Date();
      if (idx === -1) {
        const created: NotificationPreference = {
          id: randomUUID(),
          ...args.create,
          createdAt: now,
          updatedAt: now,
        };
        this.preferences.push(created);
        return { ...created };
      }
      const updated: NotificationPreference = {
        ...this.preferences[idx]!,
        ...args.update,
        updatedAt: now,
      };
      this.preferences[idx] = updated;
      return { ...updated };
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

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }
}

runNotificationsTests();

function runNotificationsTests(): void {
  const prismaMock = new NotificationsPrismaMock();
  const crypto = new CryptoService();

  let app: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>
  > extends infer M
    ? M extends { createNestApplication: (...args: never[]) => infer A }
      ? Awaited<A>
      : never
    : never;
  let baseUrl = '';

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
    await app.listen(0);
    const addr = app.getHttpServer().address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;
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

  test('Generates notifications for like, reply, repost, follow, and reply-to-reply, skipping self and disabled prefs', async () => {
    const server = app.getHttpServer();
    const { user: ada, token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { user: bob, token: bobToken } = authUser({ username: 'bob_smith' });
    const post = prismaMock.seedPost(bob.id, 'Bob post');

    // Follow -> FOLLOW
    await request(server)
      .post('/users/bob_smith/follow')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    // Like -> LIKE
    await request(server)
      .post(`/posts/${post.id}/like`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    // Repost -> REPOST
    await request(server)
      .post(`/posts/${post.id}/repost`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    // Reply -> REPLY
    const replyRes = await request(server)
      .post(`/posts/${post.id}/replies`)
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ content: 'Nice post!' })
      .expect(201);
    const replyId = replyRes.body.data.reply.id as string;

    // Self-like by Bob -> NO notification
    await request(server)
      .post(`/posts/${post.id}/like`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);

    // Failed like on missing post -> NO notification
    await request(server)
      .post('/posts/nonexistent/like')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(404);

    // Bob replies to Ada's reply -> Ada gets REPLY_TO_REPLY
    await request(server)
      .post(`/replies/${replyId}/replies`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ content: 'Thanks Ada!' })
      .expect(201);

    const bobUnread = await request(server)
      .get('/notifications/unread-count')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    assert.equal(bobUnread.body.data.unreadCount, 4);

    const adaList = await request(server)
      .get('/notifications')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(adaList.body.data.items.length, 1);
    assert.equal(adaList.body.data.items[0].type, 'REPLY_TO_REPLY');

    // Disable likes preference for Bob, then another user likes Bob's post -> like succeeds, no notification
    await request(server)
      .patch('/notifications/preferences')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ likes: false })
      .expect(200);

    const { token: carolToken } = authUser({ username: 'carol_d' });
    const carolLike = await request(server)
      .post(`/posts/${post.id}/like`)
      .set('Authorization', `Bearer ${carolToken}`)
      .expect(200);
    assert.equal(carolLike.body.data.liked, true);

    const bobUnreadAfterPref = await request(server)
      .get('/notifications/unread-count')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    assert.equal(bobUnreadAfterPref.body.data.unreadCount, 4);
    assert.ok(ada.id);
  });

  test('Notification API: pagination, mark one/all read, delete one, clear all, and IDOR protection', async () => {
    const server = app.getHttpServer();
    const { token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { user: bob, token: bobToken } = authUser({ username: 'bob_smith' });
    const post1 = prismaMock.seedPost(bob.id, 'P1');
    const post2 = prismaMock.seedPost(bob.id, 'P2');
    const post3 = prismaMock.seedPost(bob.id, 'P3');

    await request(server)
      .post(`/posts/${post1.id}/like`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    await request(server)
      .post(`/posts/${post2.id}/like`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    await request(server)
      .post(`/posts/${post3.id}/like`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    // Pagination
    const p1 = await request(server)
      .get('/notifications?limit=2')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    assert.equal(p1.body.data.items.length, 2);
    assert.equal(p1.body.data.hasMore, true);

    const p2 = await request(server)
      .get(`/notifications?limit=2&cursor=${p1.body.data.nextCursor}`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    assert.equal(p2.body.data.items.length, 1);
    assert.equal(p2.body.data.hasMore, false);

    const firstId = p1.body.data.items[0].id as string;

    // Ada cannot read or delete Bob's notification
    const forbidRead = await request(server)
      .patch(`/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(403);
    assert.equal(forbidRead.body.error.code, ApiErrorCode.FORBIDDEN);

    const forbidDel = await request(server)
      .delete(`/notifications/${firstId}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(403);
    assert.equal(forbidDel.body.error.code, ApiErrorCode.FORBIDDEN);

    // Mark one read
    const readOne = await request(server)
      .patch(`/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    assert.equal(readOne.body.data.isRead, true);
    assert.equal(readOne.body.data.unreadCount, 2);

    // Mark all read
    const readAll = await request(server)
      .patch('/notifications/read-all')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    assert.equal(readAll.body.data.updatedCount, 2);
    assert.equal(readAll.body.data.unreadCount, 0);

    // Delete one, then clear all
    await request(server)
      .delete(`/notifications/${firstId}`)
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);

    const clearRes = await request(server)
      .delete('/notifications')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(200);
    assert.equal(clearRes.body.data.deletedCount, 2);
    assert.equal(clearRes.body.data.unreadCount, 0);
  });

  test('WebSocket: authenticates session, rejects unauthenticated, isolates rooms, and reconnects', async () => {
    const { token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { user: bob, token: bobToken } = authUser({ username: 'bob_smith' });
    const post = prismaMock.seedPost(bob.id, 'Realtime post');

    // Unauthenticated socket should be disconnected
    const unauthSocket: Socket = ioClient(`${baseUrl}/notifications`, {
      transports: ['websocket'],
      reconnection: false,
    });
    await new Promise<void>((resolve) => {
      unauthSocket.on('disconnect', () => resolve());
      unauthSocket.on('connect_error', () => resolve());
      setTimeout(() => resolve(), 1500);
    });
    assert.equal(unauthSocket.connected, false);
    unauthSocket.close();

    // Connect authenticated Bob and Ada sockets
    const bobSocket: Socket = ioClient(`${baseUrl}/notifications`, {
      transports: ['websocket'],
      auth: { token: bobToken },
      reconnection: true,
    });
    const adaSocket: Socket = ioClient(`${baseUrl}/notifications`, {
      transports: ['websocket'],
      auth: { token: adaToken },
      reconnection: false,
    });

    await Promise.all([
      new Promise<void>((resolve) => bobSocket.on('connect', () => resolve())),
      new Promise<void>((resolve) => adaSocket.on('connect', () => resolve())),
    ]);

    let adaReceived = false;
    adaSocket.on('notification:new', () => {
      adaReceived = true;
    });

    const bobNotifPromise = new Promise<{ notification: { type: string }; unreadCount: number }>(
      (resolve) => {
        bobSocket.once('notification:new', (payload) => resolve(payload));
      },
    );

    // Ada likes Bob's post
    await request(app.getHttpServer())
      .post(`/posts/${post.id}/like`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    const received = await bobNotifPromise;
    assert.equal(received.notification.type, 'LIKE');
    assert.equal(received.unreadCount, 1);

    await new Promise((r) => setTimeout(r, 80));
    assert.equal(adaReceived, false);

    // Reconnection test
    bobSocket.disconnect();
    assert.equal(bobSocket.connected, false);
    bobSocket.connect();
    await new Promise<void>((resolve) => bobSocket.on('connect', () => resolve()));
    assert.equal(bobSocket.connected, true);

    // Malformed percent-encoded cookie should cleanly disconnect without crashing gateway
    const malformedCookieSocket: Socket = ioClient(`${baseUrl}/notifications`, {
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: {
        cookie: 'bad_cookie=%E0%A4%A; ping_session=invalid_token',
      },
    });
    await new Promise<void>((resolve) => {
      malformedCookieSocket.on('disconnect', () => resolve());
      malformedCookieSocket.on('connect_error', () => resolve());
      setTimeout(() => resolve(), 1000);
    });
    assert.equal(malformedCookieSocket.connected, false);
    malformedCookieSocket.close();

    bobSocket.close();
    adaSocket.close();
  });

  void test('NotificationsService deduplicates repeated like, repost, and follow toggles', async () => {
    const notificationsService = app.get(NotificationsService);
    const alice = prismaMock.seedUser({ username: 'alice_dedup' });
    const bob = prismaMock.seedUser({ username: 'bob_dedup' });
    const post = prismaMock.seedPost(bob.id, 'Deduplicate likes and reposts');

    // Like -> unlike -> like again should keep a single LIKE notification row
    await notificationsService.handleInteractionEvent({
      type: 'POST_LIKED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });
    await notificationsService.handleInteractionEvent({
      type: 'POST_LIKED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });

    // Repost twice should keep a single REPOST notification row
    await notificationsService.handleInteractionEvent({
      type: 'POST_REPOSTED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });
    await notificationsService.handleInteractionEvent({
      type: 'POST_REPOSTED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });

    // Follow twice should keep a single FOLLOW notification row
    await notificationsService.handleInteractionEvent({
      type: 'USER_FOLLOWED',
      actorId: alice.id,
      recipientId: bob.id,
    });
    await notificationsService.handleInteractionEvent({
      type: 'USER_FOLLOWED',
      actorId: alice.id,
      recipientId: bob.id,
    });

    const bobNotifs = prismaMock.notifications.filter((n) => n.recipientId === bob.id);
    assert.equal(bobNotifs.length, 3);
    assert.deepEqual(bobNotifs.map((n) => n.type).sort(), ['FOLLOW', 'LIKE', 'REPOST']);
  });

  void test('NotificationsService deduplicates repeated like, repost, and follow toggles', async () => {
    const notificationsService = app.get(NotificationsService);
    const alice = prismaMock.seedUser({ username: 'alice_dedup' });
    const bob = prismaMock.seedUser({ username: 'bob_dedup' });
    const post = prismaMock.seedPost(bob.id, 'Deduplicate likes and reposts');

    // Like -> unlike -> like again should keep a single LIKE notification row
    await notificationsService.handleInteractionEvent({
      type: 'POST_LIKED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });
    await notificationsService.handleInteractionEvent({
      type: 'POST_LIKED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });

    // Repost twice should keep a single REPOST notification row
    await notificationsService.handleInteractionEvent({
      type: 'POST_REPOSTED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });
    await notificationsService.handleInteractionEvent({
      type: 'POST_REPOSTED',
      actorId: alice.id,
      recipientId: bob.id,
      postId: post.id,
    });

    // Follow twice should keep a single FOLLOW notification row
    await notificationsService.handleInteractionEvent({
      type: 'USER_FOLLOWED',
      actorId: alice.id,
      recipientId: bob.id,
    });
    await notificationsService.handleInteractionEvent({
      type: 'USER_FOLLOWED',
      actorId: alice.id,
      recipientId: bob.id,
    });

    const bobNotifs = prismaMock.notifications.filter((n) => n.recipientId === bob.id);
    assert.equal(bobNotifs.length, 3);
    assert.deepEqual(bobNotifs.map((n) => n.type).sort(), ['FOLLOW', 'LIKE', 'REPOST']);
  });
}
