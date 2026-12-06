import path from 'node:path';
import { AUTH_CONSTANTS } from '@ping/shared';
import { z } from 'zod';

const IMAGE_MIME_SET = new Set<string>(AUTH_CONSTANTS.ALLOWED_IMAGE_MIME_TYPES);
const VIDEO_MIME_SET = new Set<string>(AUTH_CONSTANTS.ALLOWED_VIDEO_MIME_TYPES);

const MIME_TO_ALLOWED_EXTENSIONS: Record<string, readonly string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/avif': ['.avif'],
  'video/mp4': ['.mp4'],
  'video/webm': ['.webm'],
};

export const mediaPurposeSchema = z.enum(['avatar', 'cover', 'post']);

export const mediaAuthSchema = z
  .object({
    purpose: mediaPurposeSchema,
    mimeType: z.string().trim().toLowerCase(),
    fileName: z.string().trim().min(1, 'File name is required').max(255),
    fileSize: z.number().int().min(1, 'File cannot be empty'),
  })
  .superRefine((data, ctx) => {
    const isImage = IMAGE_MIME_SET.has(data.mimeType);
    const isVideo = VIDEO_MIME_SET.has(data.mimeType);

    if (!isImage && !isVideo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mimeType'],
        message:
          'Unsupported media type. Allowed images: JPEG, PNG, WebP, AVIF. Videos: MP4, WebM.',
      });
      return;
    }

    if (isVideo && data.purpose !== 'post') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mimeType'],
        message: 'Profile avatar and cover must be an image (JPEG, PNG, WebP, or AVIF).',
      });
      return;
    }

    const ext = path.extname(data.fileName).toLowerCase();
    const allowedExts = MIME_TO_ALLOWED_EXTENSIONS[data.mimeType] ?? [];
    if (!ext || !allowedExts.includes(ext)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fileName'],
        message: `File extension "${ext || 'none'}" does not match MIME type ${data.mimeType}.`,
      });
    }

    const maxBytes = isVideo
      ? AUTH_CONSTANTS.VIDEO_MEDIA_MAX_BYTES
      : AUTH_CONSTANTS.IMAGE_MEDIA_MAX_BYTES;
    if (data.fileSize > maxBytes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fileSize'],
        message: isVideo ? 'Video must be 50 MB or smaller.' : 'Image must be 10 MB or smaller.',
      });
    }
  });

export const mediaValidateSchema = z.object({
  purpose: mediaPurposeSchema,
  fileId: z.string().trim().min(1, 'ImageKit fileId is required').max(256),
  url: z
    .string()
    .trim()
    .url('Valid ImageKit URL is required')
    .max(AUTH_CONSTANTS.IMAGE_URL_MAX_LENGTH)
    .refine((u) => /^https?:\/\//i.test(u), { message: 'URL must use http:// or https://' }),
  mimeType: z.string().trim().toLowerCase().min(1).max(100),
  fileSize: z.number().int().min(1).max(AUTH_CONSTANTS.VIDEO_MEDIA_MAX_BYTES),
  width: z.number().int().min(0).max(20000).optional(),
  height: z.number().int().min(0).max(20000).optional(),
});

export type MediaAuthInput = z.infer<typeof mediaAuthSchema>;
export type MediaValidateInput = z.infer<typeof mediaValidateSchema>;
