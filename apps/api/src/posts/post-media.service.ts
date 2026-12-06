import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { MediaService } from '../media/media.service';
import { PrismaService } from '../prisma/prisma.service';

const STALE_PENDING_HOURS = 24;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class PostMediaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PostMediaService.name);
  private cleanupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(MediaService) private readonly mediaService?: MediaService,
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
        uploaderId: true,
        fileId: true,
      },
      take: 100,
    });

    if (stale.length === 0) {
      return 0;
    }

    if (this.mediaService) {
      for (const item of stale) {
        if (item.fileId && item.uploaderId) {
          await this.mediaService.deleteMedia(item.uploaderId, item.fileId).catch(() => null);
        }
      }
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
