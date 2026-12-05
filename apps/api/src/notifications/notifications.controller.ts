import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiSuccessResponse,
  ClearNotificationsResult,
  DeleteNotificationResult,
  MarkAllNotificationsReadResult,
  MarkNotificationReadResult,
  NotificationPreferencesResult,
  NotificationsListResult,
  NotificationUnreadCountResult,
} from '@ping/shared';
import {
  notificationPaginationQuerySchema,
  updateNotificationPreferencesSchema,
  type NotificationPaginationQueryInput,
  type UpdateNotificationPreferencesInput,
} from '@ping/validation';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService,
  ) {}

  @Get()
  async listNotifications(
    @CurrentAuth() auth: AuthenticatedContext,
    @Query(new ZodValidationPipe(notificationPaginationQuerySchema))
    query: NotificationPaginationQueryInput,
  ): Promise<ApiSuccessResponse<NotificationsListResult>> {
    const data = await this.notificationsService.listNotifications(auth.user.id, query);
    return { success: true, data };
  }

  @Get('unread-count')
  async getUnreadCount(
    @CurrentAuth() auth: AuthenticatedContext,
  ): Promise<ApiSuccessResponse<NotificationUnreadCountResult>> {
    const data = await this.notificationsService.getUnreadCount(auth.user.id);
    return { success: true, data };
  }

  @Get('preferences')
  async getPreferences(
    @CurrentAuth() auth: AuthenticatedContext,
  ): Promise<ApiSuccessResponse<NotificationPreferencesResult>> {
    const data = await this.notificationsService.getPreferences(auth.user.id);
    return { success: true, data };
  }

  @Patch('preferences')
  async updatePreferences(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(updateNotificationPreferencesSchema))
    body: UpdateNotificationPreferencesInput,
  ): Promise<ApiSuccessResponse<NotificationPreferencesResult>> {
    const data = await this.notificationsService.updatePreferences(auth.user.id, body);
    return { success: true, data };
  }

  @Patch('read-all')
  @HttpCode(HttpStatus.OK)
  async markAllAsRead(
    @CurrentAuth() auth: AuthenticatedContext,
  ): Promise<ApiSuccessResponse<MarkAllNotificationsReadResult>> {
    const data = await this.notificationsService.markAllAsRead(auth.user.id);
    return { success: true, data };
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.OK)
  async markAsRead(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<MarkNotificationReadResult>> {
    const data = await this.notificationsService.markAsRead(auth.user.id, id);
    return { success: true, data };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteOne(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<DeleteNotificationResult>> {
    const data = await this.notificationsService.deleteOne(auth.user.id, id);
    return { success: true, data };
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  async clearAll(
    @CurrentAuth() auth: AuthenticatedContext,
  ): Promise<ApiSuccessResponse<ClearNotificationsResult>> {
    const data = await this.notificationsService.clearAll(auth.user.id);
    return { success: true, data };
  }
}
