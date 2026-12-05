import { Test } from '@nestjs/testing';
import type {
  Follow,
  Post,
  PostAttachment,
  PostLinkPreview,
  PostMedia,
  Session,
  User,
} from '@ping/database';
import { ApiErrorCode } from '@ping/shared';
import cookieParser from 'cookie-parser';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before, beforeEach } from 'node:test';
import 'reflect-metadata';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../app.module';
import { CryptoService } from '../auth/crypto.service';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertSafeExternalUrl, isPrivateOrUnsafeIp } from './link-preview.service';

class PostsPrismaMock {
  users: User[] = [];
  sessions: Session[] = [];
  follows: Follow[] = [];
  posts: Post[] = [];
  media: PostMedia[] = [];
  attachments: PostAttachment[] = [];
  linkPreviews: PostLinkPreview[] = [];
  private seq = 0;

  reset(): void {
    this.users = [];
    this.sessions = [];
    this.follows = [];
    this.posts = [];
    this.media = [];
    this.attachments = [];
    this.linkPreviews = [];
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
      coverImageUrl: null,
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

  seedFollow(followerId: string, followingId: string): void {
    this.follows.push({
      id: randomUUID(),
      followerId,
      followingId,
      createdAt: new Date(),
    });
  }

  private formatSelectedPost(post: Post): Record<string, unknown> {
    const author = this.users.find((u) => u.id === post.authorId)!;
    const media = this.media
      .filter((m) => m.postId === post.id)
      .sort((a, b) => a.position - b.position);
    const attachments = this.attachments
      .filter((a) => a.postId === post.id)
      .sort((a, b) => a.position - b.position);
    const linkPreview = this.linkPreviews.find((lp) => lp.postId === post.id) ?? null;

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
      media: media.map((m) => ({
        id: m.id,
        mediaUrl: m.mediaUrl,
        mediaType: m.mediaType,
        altText: m.altText,
        position: m.position,
        createdAt: m.createdAt,
      })),
      attachments: attachments.map((a) => ({
        id: a.id,
        url: a.url,
        mimeType: a.mimeType,
        width: a.width,
        height: a.height,
        altText: a.altText,
        position: a.position,
        createdAt: a.createdAt,
      })),
      linkPreview: linkPreview
        ? {
            id: linkPreview.id,
            url: linkPreview.url,
            title: linkPreview.title,
            description: linkPreview.description,
            imageUrl: linkPreview.imageUrl,
            siteName: linkPreview.siteName,
            createdAt: linkPreview.createdAt,
          }
        : null,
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
    update: async (args: {
      where: { id: string };
      data: { postsCount?: { increment?: number } };
    }): Promise<User> => {
      const idx = this.users.findIndex((u) => u.id === args.where.id);
      if (idx === -1) throw new Error('User not found');
      const updated = {
        ...this.users[idx]!,
        postsCount: this.users[idx]!.postsCount + (args.data.postsCount?.increment ?? 0),
      };
      this.users[idx] = updated;
      return { ...updated };
    },
    updateMany: async (args: {
      where: { id?: string; postsCount?: { gt: number } };
      data: { postsCount?: { decrement?: number } };
    }): Promise<{ count: number }> => {
      let count = 0;
      this.users = this.users.map((u) => {
        if (
          (args.where.id === undefined || u.id === args.where.id) &&
          (args.where.postsCount === undefined || u.postsCount > args.where.postsCount.gt)
        ) {
          count += 1;
          return {
            ...u,
            postsCount: Math.max(0, u.postsCount - (args.data.postsCount?.decrement ?? 0)),
          };
        }
        return u;
      });
      return { count };
    },
  };

  follow = {
    findMany: async (args: {
      where: { followerId: string };
    }): Promise<Array<{ followingId: string }>> => {
      return this.follows
        .filter((f) => f.followerId === args.where.followerId)
        .map((f) => ({ followingId: f.followingId }));
    },
  };

  post = {
    create: async (args: {
      data: {
        authorId: string;
        content: string;
        media?: {
          create: Array<{
            mediaUrl: string;
            mediaType: 'IMAGE' | 'VIDEO';
            altText: string | null;
            position: number;
          }>;
        };
      };
    }): Promise<Record<string, unknown>> => {
      this.seq += 1;
      const now = new Date(Date.now() + this.seq);
      const post: Post = {
        id: `post_${this.seq}`,
        authorId: args.data.authorId,
        content: args.data.content,
        likesCount: 0,
        repliesCount: 0,
        repostsCount: 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      this.posts.push(post);

      if (args.data.media?.create) {
        for (const m of args.data.media.create) {
          this.media.push({
            id: randomUUID(),
            postId: post.id,
            mediaUrl: m.mediaUrl,
            mediaType: m.mediaType,
            altText: m.altText,
            position: m.position,
            createdAt: now,
          });
        }
      }

      return this.formatSelectedPost(post);
    },
    findUniqueOrThrow: async (args: {
      where: { id: string };
    }): Promise<Record<string, unknown>> => {
      const found = this.posts.find((p) => p.id === args.where.id);
      if (!found) throw new Error('Post not found');
      return this.formatSelectedPost(found);
    },
    findFirst: async (args: {
      where: {
        id?: string;
        deletedAt?: null;
        author?: { isEmailVerified?: boolean };
      };
      select?: Record<string, unknown>;
    }): Promise<Record<string, unknown> | null> => {
      const found = this.posts.find((p) => {
        const matchId = args.where.id === undefined || p.id === args.where.id;
        const matchDeleted =
          args.where.deletedAt === undefined || p.deletedAt === args.where.deletedAt;
        const author = this.users.find((u) => u.id === p.authorId);
        const matchAuthor =
          args.where.author?.isEmailVerified === undefined ||
          author?.isEmailVerified === args.where.author.isEmailVerified;
        return matchId && matchDeleted && matchAuthor;
      });
      if (!found) return null;
      if (args.select && 'authorId' in args.select && !('content' in args.select)) {
        return { id: found.id, authorId: found.authorId };
      }
      return this.formatSelectedPost(found);
    },
    findMany: async (args: {
      where: {
        authorId?: string | { in: string[] };
        deletedAt?: null;
        OR?: Array<{ authorId?: string | { in: string[] } }>;
      };
      take?: number;
      cursor?: { id: string };
      skip?: number;
    }): Promise<Array<Record<string, unknown>>> => {
      let matches = this.posts.filter((p) => {
        const matchDeleted =
          args.where.deletedAt === undefined || p.deletedAt === args.where.deletedAt;
        let matchAuthor = true;
        if (typeof args.where.authorId === 'string') {
          matchAuthor = p.authorId === args.where.authorId;
        } else if (args.where.authorId && 'in' in args.where.authorId) {
          matchAuthor = args.where.authorId.in.includes(p.authorId);
        } else if (args.where.OR) {
          matchAuthor = args.where.OR.some((branch) => {
            if (typeof branch.authorId === 'string') return p.authorId === branch.authorId;
            if (branch.authorId && 'in' in branch.authorId) {
              return branch.authorId.in.includes(p.authorId);
            }
            return false;
          });
        }
        return matchDeleted && matchAuthor;
      });

      matches = [...matches].sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        return diff !== 0 ? diff : b.id.localeCompare(a.id);
      });

      if (args.cursor) {
        const idx = matches.findIndex((p) => p.id === args.cursor!.id);
        if (idx !== -1) {
          matches = matches.slice(idx + (args.skip ?? 0));
        }
      }

      if (args.take !== undefined) {
        matches = matches.slice(0, args.take);
      }

      return matches.map((p) => this.formatSelectedPost(p));
    },
    updateMany: async (args: {
      where: { id: string; authorId: string; deletedAt: null };
      data: { deletedAt: Date };
    }): Promise<{ count: number }> => {
      let count = 0;
      this.posts = this.posts.map((p) => {
        if (
          p.id === args.where.id &&
          p.authorId === args.where.authorId &&
          p.deletedAt === args.where.deletedAt
        ) {
          count += 1;
          return { ...p, deletedAt: args.data.deletedAt };
        }
        return p;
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

  postAttachment = {
    create: async (args: {
      data: {
        uploaderId?: string | null;
        url: string;
        mimeType: string;
        width: number;
        height: number;
        position?: number;
      };
    }): Promise<PostAttachment> => {
      const att: PostAttachment = {
        id: randomUUID(),
        postId: null,
        uploaderId: args.data.uploaderId ?? null,
        url: args.data.url,
        mimeType: args.data.mimeType,
        width: args.data.width,
        height: args.data.height,
        altText: null,
        position: args.data.position ?? 0,
        createdAt: new Date(),
      };
      this.attachments.push(att);
      return { ...att };
    },
    findMany: async (args: {
      where: { id?: { in: string[] }; uploaderId?: string; postId?: string | null };
    }): Promise<Array<{ id: string }>> => {
      return this.attachments
        .filter((a) => {
          const matchId = !args.where.id?.in || args.where.id.in.includes(a.id);
          const matchUploader =
            args.where.uploaderId === undefined || a.uploaderId === args.where.uploaderId;
          const matchPost = args.where.postId === undefined || a.postId === args.where.postId;
          return matchId && matchUploader && matchPost;
        })
        .map((a) => ({ id: a.id }));
    },
    update: async (args: {
      where: { id: string };
      data: { postId?: string | null; position?: number; altText?: string | null };
    }): Promise<PostAttachment> => {
      const idx = this.attachments.findIndex((a) => a.id === args.where.id);
      if (idx === -1) throw new Error('Attachment not found');
      const updated: PostAttachment = { ...this.attachments[idx]!, ...args.data };
      this.attachments[idx] = updated;
      return { ...updated };
    },
  };

  postLike = {
    findMany: async (): Promise<Array<{ postId: string }>> => [],
  };

  postRepost = {
    findMany: async (): Promise<Array<{ postId: string }>> => [],
  };

  bookmark = {
    findMany: async (): Promise<Array<{ postId: string }>> => [],
  };

  postReply = {
    findMany: async (): Promise<Array<{ parentReplyId: string | null }>> => [],
  };

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }
}

runPostsTests();

function runPostsTests(): void {
  const prismaMock = new PostsPrismaMock();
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

  test('Post creation requires authentication and validates 1..280 characters', async () => {
    const server = app.getHttpServer();
    const { user, token } = authUser({ username: 'ada_lovelace' });

    // Unauthenticated rejected
    await request(server).post('/posts').send({ content: 'Hello Ping' }).expect(401);
    await request(server).get('/feed').expect(401);

    // Empty & whitespace rejected
    await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: '' })
      .expect(400);

    await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: '   \n\t   ' })
      .expect(400);

    // 281 characters rejected
    await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'x'.repeat(281) })
      .expect(400);

    // 280 characters accepted
    const maxRes = await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({
        content: 'x'.repeat(280),
        media: [
          {
            mediaUrl: 'https://example.com/diagram.png',
            mediaType: 'IMAGE',
            altText: 'Analytical Engine diagram',
          },
        ],
      })
      .expect(201);

    assert.equal(maxRes.body.data.post.content.length, 280);
    assert.equal(maxRes.body.data.post.isOwner, true);
    assert.equal(maxRes.body.data.post.author.username, 'ada_lovelace');
    assert.equal(maxRes.body.data.post.author.email, undefined);
    assert.equal(maxRes.body.data.post.media.length, 1);
    assert.equal(maxRes.body.data.post.media[0].altText, 'Analytical Engine diagram');
    assert.equal(prismaMock.users.find((u) => u.id === user.id)!.postsCount, 1);
  });

  test('Individual post retrieval, replies endpoint, owner deletion, and IDOR protection', async () => {
    const server = app.getHttpServer();
    const { user: ada, token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { token: graceToken } = authUser({ username: 'grace_hopper' });

    const created = await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ content: 'First post on Ping!' })
      .expect(201);
    const postId = created.body.data.post.id as string;

    // Public retrieval
    const getAnon = await request(server).get(`/posts/${postId}`).expect(200);
    assert.equal(getAnon.body.data.post.isOwner, false);
    assert.equal(getAnon.body.data.post.content, 'First post on Ping!');

    // Replies structure
    const repliesRes = await request(server).get(`/posts/${postId}/replies`).expect(200);
    assert.deepEqual(repliesRes.body.data, { items: [], nextCursor: null, hasMore: false });

    // Non-owner cannot delete
    const forbiddenDel = await request(server)
      .delete(`/posts/${postId}`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(403);
    assert.equal(forbiddenDel.body.error.code, ApiErrorCode.FORBIDDEN);

    // Owner deletes
    const delRes = await request(server)
      .delete(`/posts/${postId}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(delRes.body.data.deleted, true);
    assert.equal(prismaMock.users.find((u) => u.id === ada.id)!.postsCount, 0);

    // Deleted post is no longer accessible
    await request(server).get(`/posts/${postId}`).expect(404);
    await request(server).get(`/posts/${postId}/replies`).expect(404);
    await request(server)
      .delete(`/posts/${postId}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(404);
  });

  test('Home feed and user timelines return newest first with cursor pagination and exclude deleted/unfollowed posts', async () => {
    const server = app.getHttpServer();
    const { user: ada, token: adaToken } = authUser({ username: 'ada_lovelace' });
    const { user: grace, token: graceToken } = authUser({ username: 'grace_hopper' });
    const { token: outsiderToken } = authUser({ username: 'outsider_user' });

    // Ada follows Grace (but not outsider)
    prismaMock.seedFollow(ada.id, grace.id);

    await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ content: 'Grace post 1' })
      .expect(201);

    await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ content: 'Outsider post (should not appear in Ada feed)' })
      .expect(201);

    const adaPost = await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ content: 'Ada post 1' })
      .expect(201);

    await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ content: 'Grace post 2' })
      .expect(201);

    // Feed page 1 (limit=2) -> Grace post 2, Ada post 1
    const feed1 = await request(server)
      .get('/feed?limit=2')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(feed1.body.data.items.length, 2);
    assert.equal(feed1.body.data.hasMore, true);
    assert.equal(feed1.body.data.items[0].content, 'Grace post 2');
    assert.equal(feed1.body.data.items[1].content, 'Ada post 1');
    assert.equal(feed1.body.data.items[1].isOwner, true);

    // Feed page 2 -> Grace post 1
    const feed2 = await request(server)
      .get(`/feed?limit=2&cursor=${feed1.body.data.nextCursor}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(feed2.body.data.items.length, 1);
    assert.equal(feed2.body.data.hasMore, false);
    assert.equal(feed2.body.data.items[0].content, 'Grace post 1');

    // Public user timeline for grace_hopper
    const gracePosts = await request(server).get('/users/grace_hopper/posts?limit=1').expect(200);
    assert.equal(gracePosts.body.data.items.length, 1);
    assert.equal(gracePosts.body.data.hasMore, true);
    assert.equal(gracePosts.body.data.items[0].content, 'Grace post 2');

    // Delete Ada's post and verify it disappears from feed and Ada's profile timeline
    await request(server)
      .delete(`/posts/${adaPost.body.data.post.id}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);

    const feedAfterDelete = await request(server)
      .get('/feed')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(feedAfterDelete.body.data.items.length, 2);
    assert.ok(
      feedAfterDelete.body.data.items.every(
        (p: { id: string }) => p.id !== adaPost.body.data.post.id,
      ),
    );

    const adaProfilePosts = await request(server).get('/users/ada_lovelace/posts').expect(200);
    assert.equal(adaProfilePosts.body.data.items.length, 0);
  });

  void test('Image upload validates MIME/magic bytes, enforces 4-attachment cap, and serializes attachments', async () => {
    const server = app.getHttpServer();
    const ada = prismaMock.seedUser({ username: 'ada_media' });
    const adaToken = 'ada-media-token';
    prismaMock.seedSession(ada.id, crypto.hashSessionToken(adaToken));

    // Reject invalid text payload disguised as PNG
    await request(server)
      .post('/posts/media')
      .set('Authorization', `Bearer ${adaToken}`)
      .attach('file', Buffer.from('not-a-real-image'), {
        filename: 'fake.png',
        contentType: 'image/png',
      })
      .expect(400);

    // Upload valid PNG generated with sharp
    const pngBuffer = await sharp({
      create: { width: 12, height: 10, channels: 3, background: { r: 255, g: 77, b: 45 } },
    })
      .png()
      .toBuffer();

    const uploadIds: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = await request(server)
        .post('/posts/media')
        .set('Authorization', `Bearer ${adaToken}`)
        .attach('file', pngBuffer, {
          filename: `img-${i}.png`,
          contentType: 'image/png',
        })
        .expect(201);

      assert.equal(res.body.data.mimeType, 'image/png');
      assert.equal(res.body.data.width, 12);
      assert.equal(res.body.data.height, 10);
      assert.ok(res.body.data.url.startsWith('/uploads/posts/'));
      uploadIds.push(res.body.data.id);
    }

    // Reject > 4 attachments on post creation
    await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        content: 'Too many images',
        attachmentIds: uploadIds,
      })
      .expect(400);

    // Create post with 2 attachments + alt text
    const createdRes = await request(server)
      .post('/posts')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        content: 'Signal & Paper gallery',
        attachments: [
          { id: uploadIds[0], altText: 'Vermilion square one' },
          { id: uploadIds[1], altText: 'Vermilion square two' },
        ],
      })
      .expect(201);

    assert.equal(createdRes.body.data.post.attachments.length, 2);
    assert.equal(createdRes.body.data.post.attachments[0].altText, 'Vermilion square one');
    assert.equal(createdRes.body.data.post.attachments[1].position, 1);

    // Verify attachments appear in GET /posts/:id and GET /feed
    const fetched = await request(server)
      .get(`/posts/${createdRes.body.data.post.id}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(fetched.body.data.post.attachments.length, 2);

    const feed = await request(server)
      .get('/feed')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(feed.body.data.items[0].attachments.length, 2);
  });

  void test('SSRF protection blocks private, loopback, and metadata IPs on link previews', async () => {
    const server = app.getHttpServer();
    assert.equal(isPrivateOrUnsafeIp('127.0.0.1'), true);
    assert.equal(isPrivateOrUnsafeIp('10.0.0.5'), true);
    assert.equal(isPrivateOrUnsafeIp('172.16.5.4'), true);
    assert.equal(isPrivateOrUnsafeIp('192.168.1.1'), true);
    assert.equal(isPrivateOrUnsafeIp('169.254.169.254'), true);
    assert.equal(isPrivateOrUnsafeIp('::1'), true);
    assert.equal(isPrivateOrUnsafeIp('93.184.216.34'), false);

    await assert.rejects(() =>
      assertSafeExternalUrl('https://internal.example.com', async () => [
        { address: '127.0.0.1', family: 4 },
      ]),
    );
    await assert.rejects(() =>
      assertSafeExternalUrl('https://metadata.example.com', async () => [
        { address: '169.254.169.254', family: 4 },
      ]),
    );

    const ada = prismaMock.seedUser({ username: 'ada_ssrf' });
    const adaToken = 'ada-ssrf-token';
    prismaMock.seedSession(ada.id, crypto.hashSessionToken(adaToken));

    await request(server)
      .get('/posts/link-preview?url=http://127.0.0.1/admin')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(400);

    await request(server)
      .get('/posts/link-preview?url=http://169.254.169.254/latest/meta-data/')
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(400);
  });
}
