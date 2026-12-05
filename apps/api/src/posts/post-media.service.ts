import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AUTH_CONSTANTS, ApiErrorCode, type UploadedPostMediaResult } from '@ping/shared';
import sharp from 'sharp';
import { AppException } from '../common/errors/app-exception';
import { PrismaService } from '../prisma/prisma.service';

export interface UploadedFilePayload {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

export type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

const MIME_TO_EXT: Record<SupportedImageMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export const UPLOADS_ROOT_DIR = path.resolve(__dirname, '..', '..', 'uploads');
export const POST_UPLOADS_DIR = path.join(UPLOADS_ROOT_DIR, 'posts');

export function detectImageMimeFromMagicBytes(buffer: Buffer): SupportedImageMime | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return 'image/gif';
  }

  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

@Injectable()
export class PostMediaService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async uploadPostImage(
    userId: string,
    file: UploadedFilePayload | undefined,
  ): Promise<UploadedPostMediaResult> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Image file is required',
      });
    }

    if (file.size > AUTH_CONSTANTS.POST_MEDIA_MAX_BYTES) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Image must be 5 MB or smaller',
      });
    }

    const detectedMime = detectImageMimeFromMagicBytes(file.buffer);
    if (!detectedMime) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Unsupported or invalid image file. Allowed: JPEG, PNG, WebP, GIF.',
      });
    }

    const claimedMime = file.mimetype.toLowerCase();
    if (claimedMime && claimedMime !== detectedMime) {
      // Allow image/jpg alias for image/jpeg
      const normalizedClaimed = claimedMime === 'image/jpg' ? 'image/jpeg' : claimedMime;
      if (normalizedClaimed !== detectedMime) {
        throw new AppException({
          code: ApiErrorCode.VALIDATION_ERROR,
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'File MIME type does not match image contents',
        });
      }
    }

    let sanitizedBuffer: Buffer;
    let width = 0;
    let height = 0;

    try {
      const pipeline = sharp(
        file.buffer,
        detectedMime === 'image/gif' ? { animated: true } : undefined,
      );
      const metadata = await pipeline.metadata();
      width = metadata.width ?? 0;
      height = metadata.height ?? 0;

      if (width <= 0 || height <= 0) {
        throw new Error('Invalid image dimensions');
      }

      if (detectedMime === 'image/jpeg') {
        sanitizedBuffer = await pipeline.rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
        const rotatedMeta = await sharp(sanitizedBuffer).metadata();
        width = rotatedMeta.width ?? width;
        height = rotatedMeta.height ?? height;
      } else if (detectedMime === 'image/png') {
        sanitizedBuffer = await pipeline.rotate().png({ compressionLevel: 8 }).toBuffer();
      } else if (detectedMime === 'image/webp') {
        sanitizedBuffer = await pipeline.rotate().webp({ quality: 88 }).toBuffer();
      } else {
        // GIF: re-encode without metadata
        sanitizedBuffer = await pipeline.gif().toBuffer();
      }
    } catch {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Corrupted or unreadable image file',
      });
    }

    const ext = MIME_TO_EXT[detectedMime];
    const filename = `${randomUUID()}.${ext}`;
    const filePath = path.join(POST_UPLOADS_DIR, filename);
    const publicUrl = `/uploads/posts/${filename}`;

    await mkdir(POST_UPLOADS_DIR, { recursive: true });
    await writeFile(filePath, sanitizedBuffer);

    try {
      const attachment = await this.prisma.postAttachment.create({
        data: {
          uploaderId: userId,
          url: publicUrl,
          mimeType: detectedMime,
          width,
          height,
          position: 0,
        },
        select: {
          id: true,
          url: true,
          width: true,
          height: true,
          mimeType: true,
        },
      });

      return attachment;
    } catch (error) {
      await unlink(filePath).catch(() => null);
      throw error;
    }
  }
}
