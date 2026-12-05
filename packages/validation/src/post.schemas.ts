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

export const presignPostMediaSchema = z.object({
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif'], {
    message: 'Unsupported image type. Allowed: JPEG, PNG, WebP, GIF.',
  }),
  fileSize: z
    .number()
    .int()
    .min(1, 'File cannot be empty')
    .max(AUTH_CONSTANTS.POST_MEDIA_MAX_BYTES, 'Image must be 5 MB or smaller'),
  width: z.number().int().min(1).max(20000).optional(),
  height: z.number().int().min(1).max(20000).optional(),
});

export const postAttachmentInputSchema = z.object({
  id: z.string().trim().min(1, 'Attachment ID is required').max(128),
  altText: z
    .string()
    .trim()
    .max(
      AUTH_CONSTANTS.POST_ATTACHMENT_ALT_MAX_LENGTH,
      `Alt text must be at most ${AUTH_CONSTANTS.POST_ATTACHMENT_ALT_MAX_LENGTH} characters`,
    )
    .optional(),
});

export const linkPreviewUrlSchema = z
  .string()
  .trim()
  .max(AUTH_CONSTANTS.IMAGE_URL_MAX_LENGTH, 'URL is too long')
  .url('Enter a valid URL')
  .refine((url) => /^https?:\/\//i.test(url), {
    message: 'URL must use http:// or https://',
  });

export const linkPreviewQuerySchema = z.object({
  url: linkPreviewUrlSchema,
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
  attachmentIds: z
    .array(z.string().trim().min(1).max(128))
    .max(
      AUTH_CONSTANTS.POST_MAX_MEDIA,
      `A post can have at most ${AUTH_CONSTANTS.POST_MAX_MEDIA} attachments`,
    )
    .optional(),
  attachments: z
    .array(postAttachmentInputSchema)
    .max(
      AUTH_CONSTANTS.POST_MAX_MEDIA,
      `A post can have at most ${AUTH_CONSTANTS.POST_MAX_MEDIA} attachments`,
    )
    .optional(),
  linkPreviewUrl: linkPreviewUrlSchema.optional().nullable(),
});

export const createReplySchema = z.object({
  content: postContentSchema,
});

export const postPaginationQuerySchema = z.object({
  cursor: z.string().trim().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type PresignPostMediaInput = z.infer<typeof presignPostMediaSchema>;
export type PostMediaItemInput = z.infer<typeof postMediaItemSchema>;
export type PostAttachmentInput = z.infer<typeof postAttachmentInputSchema>;
export type LinkPreviewQueryInput = z.infer<typeof linkPreviewQuerySchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CreateReplyInput = z.infer<typeof createReplySchema>;
export type PostPaginationQueryInput = z.infer<typeof postPaginationQuerySchema>;
