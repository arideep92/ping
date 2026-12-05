import { AUTH_CONSTANTS } from '@ping/shared';
import { z } from 'zod';

export const postContentSchema = z
  .string()
  .trim()
  .min(1, 'Post content cannot be empty')
  .max(
    AUTH_CONSTANTS.POST_MAX_LENGTH,
    `Post content must be at most ${AUTH_CONSTANTS.POST_MAX_LENGTH} characters`,
  );

export const postMediaItemSchema = z.object({
  mediaUrl: z
    .string()
    .trim()
    .max(AUTH_CONSTANTS.IMAGE_URL_MAX_LENGTH, 'Media URL is too long')
    .url('Enter a valid media URL')
    .refine((url) => /^https?:\/\//i.test(url), {
      message: 'Media URL must use http:// or https://',
    }),
  mediaType: z.enum(['IMAGE', 'VIDEO']).default('IMAGE'),
  altText: z
    .string()
    .trim()
    .max(
      AUTH_CONSTANTS.POST_ALT_TEXT_MAX_LENGTH,
      `Alt text must be at most ${AUTH_CONSTANTS.POST_ALT_TEXT_MAX_LENGTH} characters`,
    )
    .optional(),
});

export const createPostSchema = z.object({
  content: postContentSchema,
  media: z
    .array(postMediaItemSchema)
    .max(
      AUTH_CONSTANTS.POST_MAX_MEDIA,
      `A post can have at most ${AUTH_CONSTANTS.POST_MAX_MEDIA} attachments`,
    )
    .optional(),
});

export const postPaginationQuerySchema = z.object({
  cursor: z.string().trim().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type PostMediaItemInput = z.infer<typeof postMediaItemSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type PostPaginationQueryInput = z.infer<typeof postPaginationQuerySchema>;
