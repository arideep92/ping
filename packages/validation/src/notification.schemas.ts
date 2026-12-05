import { z } from 'zod';

export const notificationPaginationQuerySchema = z.object({
  cursor: z.string().trim().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const updateNotificationPreferencesSchema = z.object({
  likes: z.boolean().optional(),
  replies: z.boolean().optional(),
  reposts: z.boolean().optional(),
  follows: z.boolean().optional(),
});

export type NotificationPaginationQueryInput = z.infer<typeof notificationPaginationQuerySchema>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
