import { NotFoundError } from '@imagekit/nodejs';
import { Test } from '@nestjs/testing';
import type { MediaAsset, PostAttachment, Session, User } from '@ping/database';
import cookieParser from 'cookie-parser';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before, beforeEach } from 'node:test';
import 'reflect-metadata';
import request from 'supertest';
import { AppModule } from '../app.module';
import { CryptoService } from '../auth/crypto.service';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { loadImageKitConfig } from '../config/env';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { MediaService, type ImageKitClientLike } from './media.service';

class MediaPrismaMock {
  users: User[] = [];
  sessions: Session[] = [];
  mediaAssets: MediaAsset[] = [];
  postAttachments: PostAttachment[] = [];

  reset(): void {
    this.users = [];
    this.sessions = [];
    this.mediaAssets = [];
    this.postAttachments = [];
  }

  seedUser(overrides: Partial<User> = {}): User {
    const now = new Date();
    const user: User = {
      id: randomUUID(),
      fullName: 'Media User',
      username: `media_${this.users.length + 1}`,
      email: `media_${this.users.length + 1}@example.com`,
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
      expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      revokedAt: null,
      lastUsedAt: now,
      createdAt: now,
    });
  }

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

  user = {
    findFirst: async (args: {
      where: { OR?: Array<{ avatarFileId?: string; coverImageFileId?: string }> };
    }): Promise<{
      id: string;
      avatarFileId: string | null;
      coverImageFileId: string | null;
    } | null> => {
      const clauses = args.where.OR ?? [];
      const found = this.users.find((u) =>
        clauses.some(
          (c) =>
            (c.avatarFileId !== undefined && u.avatarFileId === c.avatarFileId) ||
            (c.coverImageFileId !== undefined && u.coverImageFileId === c.coverImageFileId),
        ),
      );
      return found
        ? {
            id: found.id,
            avatarFileId: found.avatarFileId,
            coverImageFileId: found.coverImageFileId,
          }
        : null;
    },
    update: async (args: { where: { id: string }; data: Partial<User> }): Promise<User> => {
      const idx = this.users.findIndex((u) => u.id === args.where.id);
      if (idx === -1) throw new Error('User not found');
      const updated = { ...this.users[idx]!, ...args.data };
      this.users[idx] = updated;
      return { ...updated };
    },
  };

  mediaAsset = {
    findUnique: async (args: { where: { fileId: string } }): Promise<MediaAsset | null> => {
      return this.mediaAssets.find((m) => m.fileId === args.where.fileId) ?? null;
    },
    upsert: async (args: {
      where: { fileId: string };
      create: Omit<MediaAsset, 'id' | 'createdAt'>;
      update: Partial<MediaAsset>;
    }): Promise<MediaAsset> => {
      const idx = this.mediaAssets.findIndex((m) => m.fileId === args.where.fileId);
      if (idx >= 0) {
        const updated = { ...this.mediaAssets[idx]!, ...args.update };
        this.mediaAssets[idx] = updated;
        return { ...updated };
      }
      const created: MediaAsset = {
        id: randomUUID(),
        createdAt: new Date(),
        ...args.create,
      };
      this.mediaAssets.push(created);
      return { ...created };
    },
    delete: async (args: { where: { id: string } }): Promise<MediaAsset> => {
      const idx = this.mediaAssets.findIndex((m) => m.id === args.where.id);
      if (idx === -1) throw new Error('MediaAsset not found');
      const [removed] = this.mediaAssets.splice(idx, 1);
      return removed!;
    },
  };

  postAttachment = {
    findUnique: async (args: { where: { fileId: string } }): Promise<PostAttachment | null> => {
      return this.postAttachments.find((a) => a.fileId === args.where.fileId) ?? null;
    },
    create: async (args: {
      data: {
        uploaderId: string;
        status: 'PENDING' | 'READY';
        objectKey: string;
        fileId: string;
        url: string;
        mimeType: string;
        mediaType: 'IMAGE' | 'VIDEO';
        width: number;
        height: number;
        position: number;
      };
    }): Promise<PostAttachment> => {
      const att: PostAttachment = {
        id: randomUUID(),
        postId: null,
        uploaderId: args.data.uploaderId,
        status: args.data.status,
        objectKey: args.data.objectKey,
        fileId: args.data.fileId,
        url: args.data.url,
        mimeType: args.data.mimeType,
        mediaType: args.data.mediaType,
        width: args.data.width,
        height: args.data.height,
        altText: null,
        position: args.data.position,
        createdAt: new Date(),
      };
      this.postAttachments.push(att);
      return { ...att };
    },
    delete: async (args: { where: { id: string } }): Promise<PostAttachment> => {
      const idx = this.postAttachments.findIndex((a) => a.id === args.where.id);
      if (idx === -1) throw new Error('PostAttachment not found');
      const [removed] = this.postAttachments.splice(idx, 1);
      return removed!;
    },
    findMany: async (): Promise<PostAttachment[]> => [],
    deleteMany: async (): Promise<{ count: number }> => ({ count: 0 }),
  };

  $transaction = async <T>(fn: (tx: this) => Promise<T>): Promise<T> => fn(this);
}

void test('ImageKit configuration validation catches missing, partial, and invalid endpoints', () => {
  assert.throws(() =>
    loadImageKitConfig({
      NODE_ENV: 'production',
      IMAGEKIT_PUBLIC_KEY: '',
      IMAGEKIT_PRIVATE_KEY: '',
      IMAGEKIT_URL_ENDPOINT: '',
    }),
  );

  assert.throws(() =>
    loadImageKitConfig({
      NODE_ENV: 'development',
      IMAGEKIT_PUBLIC_KEY: 'public_123',
      IMAGEKIT_PRIVATE_KEY: '',
      IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/demo',
    }),
  );

  assert.throws(() =>
    loadImageKitConfig({
      NODE_ENV: 'development',
      IMAGEKIT_PUBLIC_KEY: 'public_123',
      IMAGEKIT_PRIVATE_KEY: 'private_123',
      IMAGEKIT_URL_ENDPOINT: 'not-a-valid-url',
    }),
  );

  const valid = loadImageKitConfig({
    NODE_ENV: 'production',
    IMAGEKIT_PUBLIC_KEY: 'public_123',
    IMAGEKIT_PRIVATE_KEY: 'private_secret_123',
    IMAGEKIT_URL_ENDPOINT: 'https://ik.imagekit.io/demo/',
  });
  assert.equal(valid.isConfigured, true);
  assert.equal(valid.urlEndpoint, 'https://ik.imagekit.io/demo');
});

function runMediaTests(): void {
  const prismaMock = new MediaPrismaMock();
  const crypto = new CryptoService();

  const remoteFiles = new Map<
    string,
    { fileId: string; url: string; filePath: string; size: number; width: number; height: number }
  >();
  const deletedFileIds: string[] = [];

  const mockClient: ImageKitClientLike = {
    helper: {
      getAuthenticationParameters: () => ({
        token: 'ik_token_123',
        expire: Math.floor(Date.now() / 1000) + 1800,
        signature: 'ik_sig_abc',
      }),
    },
    files: {
      get: async (fileId: string) => {
        const found = remoteFiles.get(fileId);
        if (!found) {
          throw new Error('Not found');
        }
        return found;
      },
      delete: async (fileId: string) => {
        if (!remoteFiles.has(fileId)) {
          throw new NotFoundError(404, { message: 'File not found' }, 'Not found', new Headers());
        }
        remoteFiles.delete(fileId);
        deletedFileIds.push(fileId);
        return {};
      },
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
    process.env['IMAGEKIT_PUBLIC_KEY'] = 'public_test_key';
    process.env['IMAGEKIT_PRIVATE_KEY'] = 'private_super_secret_test_key';
    process.env['IMAGEKIT_URL_ENDPOINT'] = 'https://ik.imagekit.io/pingtest';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(EmailService)
      .useValue({ sendOtpEmail: async () => true })
      .compile();

    const mediaService = moduleRef.get(MediaService);
    (mediaService as unknown as { client: ImageKitClientLike }).client = mockClient;

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  beforeEach(() => {
    prismaMock.reset();
    remoteFiles.clear();
    deletedFileIds.length = 0;
  });

  after(async () => {
    await app.close();
  });

  void test('Unauthenticated media requests are rejected and privateKey is never exposed', async () => {
    const server = app.getHttpServer();

    await request(server)
      .post('/media/auth')
      .send({ purpose: 'avatar', mimeType: 'image/png', fileName: 'a.png', fileSize: 1024 })
      .expect(401);

    const ada = prismaMock.seedUser({ username: 'ada_ik' });
    const adaToken = 'ada-ik-token';
    prismaMock.seedSession(ada.id, crypto.hashSessionToken(adaToken));

    const authRes = await request(server)
      .post('/media/auth')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({ purpose: 'avatar', mimeType: 'image/png', fileName: 'avatar.png', fileSize: 2048 })
      .expect(200);

    assert.equal(authRes.body.data.token, 'ik_token_123');
    assert.equal(authRes.body.data.signature, 'ik_sig_abc');
    assert.equal(authRes.body.data.publicKey, 'public_test_key');
    assert.equal(authRes.body.data.urlEndpoint, 'https://ik.imagekit.io/pingtest');
    assert.equal(authRes.body.data.folder, `/ping/users/${ada.id}/avatars`);
    assert.ok(authRes.body.data.fileName.endsWith('.png'));
    assert.equal('privateKey' in authRes.body.data, false);
    assert.equal(JSON.stringify(authRes.body).includes('private_super_secret_test_key'), false);
  });

  void test('Validates MIME types, extensions, size limits, ownership, and safe deletion', async () => {
    const server = app.getHttpServer();
    const ada = prismaMock.seedUser({ username: 'ada_ik_2' });
    const adaToken = 'ada-ik-token-2';
    prismaMock.seedSession(ada.id, crypto.hashSessionToken(adaToken));

    const grace = prismaMock.seedUser({ username: 'grace_ik' });
    const graceToken = 'grace-ik-token';
    prismaMock.seedSession(grace.id, crypto.hashSessionToken(graceToken));

    // Disallow executable / non-media MIME
    await request(server)
      .post('/media/auth')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        purpose: 'post',
        mimeType: 'application/x-msdownload',
        fileName: 'malware.exe',
        fileSize: 1024,
      })
      .expect(400);

    // Disallow extension mismatch
    await request(server)
      .post('/media/auth')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        purpose: 'post',
        mimeType: 'image/png',
        fileName: 'evil.exe',
        fileSize: 1024,
      })
      .expect(400);

    // Disallow video for avatar
    await request(server)
      .post('/media/auth')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        purpose: 'avatar',
        mimeType: 'video/mp4',
        fileName: 'clip.mp4',
        fileSize: 1024,
      })
      .expect(400);

    // Disallow >10 MB image
    await request(server)
      .post('/media/auth')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        purpose: 'post',
        mimeType: 'image/webp',
        fileName: 'huge.webp',
        fileSize: 10 * 1024 * 1024 + 1,
      })
      .expect(400);

    // Allow 25 MB MP4 video for post
    const videoAuth = await request(server)
      .post('/media/auth')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        purpose: 'post',
        mimeType: 'video/mp4',
        fileName: 'demo.mp4',
        fileSize: 25 * 1024 * 1024,
      })
      .expect(200);
    assert.equal(videoAuth.body.data.folder, `/ping/users/${ada.id}/posts`);

    // Register & validate ImageKit uploaded file for Ada
    const fileId = 'ik_file_ada_1';
    remoteFiles.set(fileId, {
      fileId,
      url: `https://ik.imagekit.io/pingtest/ping/users/${ada.id}/posts/photo.avif`,
      filePath: `/ping/users/${ada.id}/posts/photo.avif`,
      size: 4096,
      width: 800,
      height: 600,
    });

    // Grace cannot claim Ada's fileId
    await request(server)
      .post('/media/validate')
      .set('Authorization', `Bearer ${graceToken}`)
      .send({
        purpose: 'post',
        fileId,
        url: `https://ik.imagekit.io/pingtest/ping/users/${ada.id}/posts/photo.avif`,
        mimeType: 'image/avif',
        fileSize: 4096,
      })
      .expect(403);

    // Ada validates her own file
    const validated = await request(server)
      .post('/media/validate')
      .set('Authorization', `Bearer ${adaToken}`)
      .send({
        purpose: 'post',
        fileId,
        url: `https://ik.imagekit.io/pingtest/ping/users/${ada.id}/posts/photo.avif`,
        mimeType: 'image/avif',
        fileSize: 4096,
        width: 800,
        height: 600,
      })
      .expect(200);
    assert.equal(validated.body.data.fileId, fileId);
    assert.equal(prismaMock.postAttachments.length, 1);

    // Grace cannot delete Ada's file
    await request(server)
      .delete(`/media/${fileId}`)
      .set('Authorization', `Bearer ${graceToken}`)
      .expect(403);

    // Simulate file already deleted on ImageKit before Ada deletes it -> still succeeds cleanly
    remoteFiles.delete(fileId);
    await request(server)
      .delete(`/media/${fileId}`)
      .set('Authorization', `Bearer ${adaToken}`)
      .expect(200);
    assert.equal(prismaMock.mediaAssets.length, 0);
    assert.equal(prismaMock.postAttachments.length, 0);
  });
}

runMediaTests();
