import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { PresignPostMediaResult } from '@ping/shared';
import type { PresignPostMediaInput } from '@ping/validation';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

const PRESIGN_EXPIRES_IN_SECONDS = 120;
const STALE_PENDING_HOURS = 24;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class PostMediaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostMediaService.name);
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  onModuleInit(): void {
    this.cleanupTimer = setInterval(() => {
      void this.cleanupStalePendingAttachments().catch((err) => {
        this.logger.warn(`Failed stale attachment cleanup: ${String(err)}`);
      });
    }, CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  async presignPostMedia(
    userId: string,
    input: PresignPostMediaInput,
  ): Promise<PresignPostMediaResult> {
    const objectKey = this.storage.buildPostMediaKey(userId, input.mimeType);
    const publicUrl = this.storage.getPublicUrl(objectKey);
    const uploadUrl = await this.storage.createPresignedUploadUrl({
      objectKey,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      expiresIn: PRESIGN_EXPIRES_IN_SECONDS,
    });

    const attachment = await this.prisma.postAttachment.create({
      data: {
        uploaderId: userId,
        status: 'PENDING',
        objectKey,
        url: publicUrl,
        mimeType: input.mimeType,
        width: input.width ?? 0,
        height: input.height ?? 0,
        position: 0,
      },
      select: {
        id: true,
      },
    });

    return {
      attachmentId: attachment.id,
      uploadUrl,
      publicUrl,
      headers: {
        'Content-Type': input.mimeType,
      },
      expiresIn: PRESIGN_EXPIRES_IN_SECONDS,
    };
  }

  async cleanupStalePendingAttachments(
    olderThanMs = STALE_PENDING_HOURS * 60 * 60 * 1000,
  ): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMs);
    const stale = await this.prisma.postAttachment.findMany({
      where: {
        status: 'PENDING',
        postId: null,
        createdAt: { lt: cutoff },
      },
      select: {
        id: true,
        objectKey: true,
      },
      take: 100,
    });

    if (stale.length === 0) {
      return 0;
    }

    for (const item of stale) {
      await this.storage.deleteObject(item.objectKey).catch(() => null);
    }

    const result = await this.prisma.postAttachment.deleteMany({
      where: {
        id: { in: stale.map((item) => item.id) },
        status: 'PENDING',
        postId: null,
      },
    });

    return result.count;
  }
}
