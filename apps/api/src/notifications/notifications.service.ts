import { HttpStatus, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { NotificationType as PrismaNotificationType } from '@ping/database';
import {
  ApiErrorCode,
  type ClearNotificationsResult,
  type DeleteNotificationResult,
  type MarkAllNotificationsReadResult,
  type MarkNotificationReadResult,
  type NotificationDto,
  type NotificationEventPayload,
  type NotificationEventType,
  type NotificationPreferencesDto,
  type NotificationPreferencesResult,
  type NotificationsListResult,
  type NotificationUnreadCountResult,
} from '@ping/shared';
import type {
  NotificationPaginationQueryInput,
  UpdateNotificationPreferencesInput,
} from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { PrismaService } from '../prisma/prisma.service';
import { InteractionEventsService } from './interaction-events.service';
import { NotificationsGateway } from './notifications.gateway';

const NOTIFICATION_SELECT = {
  id: true,
  type: true,
  isRead: true,
  createdAt: true,
  readAt: true,
  actor: {
    select: {
      id: true,
      fullName: true,
      username: true,
      avatarUrl: true,
    },
  },
  post: {
    select: {
      id: true,
      content: true,
      deletedAt: true,
    },
  },
  reply: {
    select: {
      id: true,
      content: true,
      deletedAt: true,
    },
  },
} as const;

type SelectedNotification = {
  id: string;
  type: PrismaNotificationType;
  isRead: boolean;
  createdAt: Date;
  readAt: Date | null;
  actor: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
  };
  post: {
    id: string;
    content: string;
    deletedAt: Date | null;
  } | null;
  reply: {
    id: string;
    content: string;
    deletedAt: Date | null;
  } | null;
};

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private listenerRegistered = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(InteractionEventsService)
    private readonly interactionEvents: InteractionEventsService,
    @Inject(NotificationsGateway) private readonly gateway: NotificationsGateway,
  ) {}

  onModuleInit(): void {
    if (!this.listenerRegistered) {
      this.listenerRegistered = true;
      this.interactionEvents.onInteraction((event) => this.handleInteractionEvent(event));
    }
  }

  private toNotificationDto(row: SelectedNotification): NotificationDto {
    return {
      id: row.id,
      type: row.type,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt ? row.readAt.toISOString() : null,
      actor: {
        id: row.actor.id,
        fullName: row.actor.fullName,
        username: row.actor.username,
        avatarUrl: row.actor.avatarUrl,
      },
      post: row.post
        ? {
            id: row.post.id,
            content: row.post.deletedAt ? '' : row.post.content,
            deleted: Boolean(row.post.deletedAt),
          }
        : null,
      reply: row.reply
        ? {
            id: row.reply.id,
            content: row.reply.deletedAt ? '' : row.reply.content,
            deleted: Boolean(row.reply.deletedAt),
          }
        : null,
    };
  }

  private mapEventType(eventType: NotificationEventType): {
    type: PrismaNotificationType;
    prefKey: keyof NotificationPreferencesDto;
  } {
    switch (eventType) {
      case 'POST_LIKED':
        return { type: 'LIKE', prefKey: 'likes' };
      case 'POST_REPLIED':
        return { type: 'REPLY', prefKey: 'replies' };
      case 'POST_REPOSTED':
        return { type: 'REPOST', prefKey: 'reposts' };
      case 'USER_FOLLOWED':
        return { type: 'FOLLOW', prefKey: 'follows' };
      case 'REPLY_REPLIED':
        return { type: 'REPLY_TO_REPLY', prefKey: 'replies' };
    }
  }

  async handleInteractionEvent(event: NotificationEventPayload): Promise<void> {
    if (event.actorId === event.recipientId) {
      return;
    }

    try {
      const { type, prefKey } = this.mapEventType(event.type);

      const prefs = await this.prisma.notificationPreference.findUnique({
        where: { userId: event.recipientId },
        select: { likes: true, replies: true, reposts: true, follows: true },
      });

      if (prefs && !prefs[prefKey]) {
        return;
      }

      const isDeduplicatedType = type === 'LIKE' || type === 'REPOST' || type === 'FOLLOW';
      let savedNotification: SelectedNotification;

      if (isDeduplicatedType && typeof this.prisma.notification.findFirst === 'function') {
        const existing = await this.prisma.notification.findFirst({
          where: {
            recipientId: event.recipientId,
            actorId: event.actorId,
            type,
            postId: event.postId ?? null,
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        });

        if (existing) {
          savedNotification = (await this.prisma.notification.update({
            where: { id: existing.id },
            data: {
              isRead: false,
              readAt: null,
              createdAt: new Date(),
            },
            select: NOTIFICATION_SELECT,
          })) as SelectedNotification;
        } else {
          savedNotification = (await this.prisma.notification.create({
            data: {
              recipientId: event.recipientId,
              actorId: event.actorId,
              type,
              postId: event.postId ?? null,
              replyId: event.replyId ?? null,
            },
            select: NOTIFICATION_SELECT,
          })) as SelectedNotification;
        }
      } else {
        savedNotification = (await this.prisma.notification.create({
          data: {
            recipientId: event.recipientId,
            actorId: event.actorId,
            type,
            postId: event.postId ?? null,
            replyId: event.replyId ?? null,
          },
          select: NOTIFICATION_SELECT,
        })) as SelectedNotification;
      }

      const unreadCount = await this.prisma.notification.count({
        where: { recipientId: event.recipientId, isRead: false },
      });

      const dto = this.toNotificationDto(savedNotification);
      this.gateway.emitNewNotification(event.recipientId, dto, unreadCount);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Failed to persist notification (${event.type}): ${msg}`);
    }
  }

  async listNotifications(
    recipientId: string,
    query: NotificationPaginationQueryInput,
  ): Promise<NotificationsListResult> {
    const rows = await this.prisma.notification.findMany({
      where: { recipientId },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: NOTIFICATION_SELECT,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = (hasMore ? rows.slice(0, query.limit) : rows) as SelectedNotification[];
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    return {
      items: pageRows.map((row) => this.toNotificationDto(row)),
      nextCursor,
      hasMore,
    };
  }

  async getUnreadCount(recipientId: string): Promise<NotificationUnreadCountResult> {
    const unreadCount = await this.prisma.notification.count({
      where: { recipientId, isRead: false },
    });
    return { unreadCount };
  }

  async markAsRead(
    recipientId: string,
    notificationId: string,
  ): Promise<MarkNotificationReadResult> {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, recipientId: true, isRead: true, readAt: true },
    });

    if (!existing) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Notification not found',
      });
    }

    if (existing.recipientId !== recipientId) {
      throw new AppException({
        code: ApiErrorCode.FORBIDDEN,
        statusCode: HttpStatus.FORBIDDEN,
        message: 'You cannot access another user’s notification',
      });
    }

    let readAt = existing.readAt;
    if (!existing.isRead) {
      readAt = new Date();
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: { isRead: true, readAt },
      });
    }

    const unreadCount = await this.prisma.notification.count({
      where: { recipientId, isRead: false },
    });

    const payload: MarkNotificationReadResult = {
      id: notificationId,
      isRead: true,
      readAt: readAt ? readAt.toISOString() : null,
      unreadCount,
    };

    this.gateway.emitNotificationRead(recipientId, payload);
    return payload;
  }

  async markAllAsRead(recipientId: string): Promise<MarkAllNotificationsReadResult> {
    const now = new Date();
    const res = await this.prisma.notification.updateMany({
      where: { recipientId, isRead: false },
      data: { isRead: true, readAt: now },
    });

    const payload: MarkAllNotificationsReadResult = {
      updatedCount: res.count,
      unreadCount: 0,
    };

    this.gateway.emitAllRead(recipientId, payload);
    return payload;
  }

  async deleteOne(recipientId: string, notificationId: string): Promise<DeleteNotificationResult> {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, recipientId: true },
    });

    if (!existing) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Notification not found',
      });
    }

    if (existing.recipientId !== recipientId) {
      throw new AppException({
        code: ApiErrorCode.FORBIDDEN,
        statusCode: HttpStatus.FORBIDDEN,
        message: 'You cannot delete another user’s notification',
      });
    }

    await this.prisma.notification.delete({
      where: { id: notificationId },
    });

    const unreadCount = await this.prisma.notification.count({
      where: { recipientId, isRead: false },
    });

    this.gateway.emitUnreadCount(recipientId, unreadCount);
    return {
      deleted: true,
      id: notificationId,
      unreadCount,
    };
  }

  async clearAll(recipientId: string): Promise<ClearNotificationsResult> {
    const res = await this.prisma.notification.deleteMany({
      where: { recipientId },
    });

    this.gateway.emitUnreadCount(recipientId, 0);
    return {
      deletedCount: res.count,
      unreadCount: 0,
    };
  }

  async getPreferences(userId: string): Promise<NotificationPreferencesResult> {
    const prefs = await this.prisma.notificationPreference.findUnique({
      where: { userId },
      select: { likes: true, replies: true, reposts: true, follows: true },
    });

    return {
      preferences: prefs ?? {
        likes: true,
        replies: true,
        reposts: true,
        follows: true,
      },
    };
  }

  async updatePreferences(
    userId: string,
    input: UpdateNotificationPreferencesInput,
  ): Promise<NotificationPreferencesResult> {
    const updated = await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        likes: input.likes ?? true,
        replies: input.replies ?? true,
        reposts: input.reposts ?? true,
        follows: input.follows ?? true,
      },
      update: {
        ...(input.likes !== undefined ? { likes: input.likes } : {}),
        ...(input.replies !== undefined ? { replies: input.replies } : {}),
        ...(input.reposts !== undefined ? { reposts: input.reposts } : {}),
        ...(input.follows !== undefined ? { follows: input.follows } : {}),
      },
      select: { likes: true, replies: true, reposts: true, follows: true },
    });

    return { preferences: updated };
  }
}
