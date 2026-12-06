import { randomUUID } from 'node:crypto';
import path from 'node:path';
import ImageKit, { NotFoundError } from '@imagekit/nodejs';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  AUTH_CONSTANTS,
  ApiErrorCode,
  type DeleteMediaResult,
  type MediaAuthResult,
  type MediaPurpose,
  type PostMediaType,
  type ValidatedMediaResult,
} from '@ping/shared';
import { AppException } from '../common/errors/app-exception';
import { loadImageKitConfig, type ImageKitConfig } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import type { MediaAuthInput, MediaValidateInput } from './media.schemas';

export interface ImageKitClientLike {
  helper: {
    getAuthenticationParameters: (
      token?: string,
      expire?: number,
    ) => { token: string; expire: number; signature: string };
  };
  files: {
    get: (fileId: string) => Promise<{
      fileId?: string;
      url?: string;
      filePath?: string;
      size?: number;
      width?: number;
      height?: number;
      mime?: string;
      fileType?: string;
    }>;
    delete: (fileId: string) => Promise<unknown>;
  };
}

const IMAGE_MIME_SET = new Set<string>(AUTH_CONSTANTS.ALLOWED_IMAGE_MIME_TYPES);
const VIDEO_MIME_SET = new Set<string>(AUTH_CONSTANTS.ALLOWED_VIDEO_MIME_TYPES);

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);
  private readonly config: ImageKitConfig;
  private readonly client: ImageKitClientLike | null;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    this.config = loadImageKitConfig();
    this.client = this.config.isConfigured
      ? (new ImageKit({ privateKey: this.config.privateKey }) as unknown as ImageKitClientLike)
      : null;

    if (!this.config.isConfigured) {
      this.logger.warn(
        'ImageKit credentials are not configured. Media upload auth endpoints will reject requests until IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and IMAGEKIT_URL_ENDPOINT are set.',
      );
    }
  }

  buildUserFolder(userId: string, purpose: MediaPurpose): string {
    const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    switch (purpose) {
      case 'avatar':
        return `/ping/users/${safeUserId}/avatars`;
      case 'cover':
        return `/ping/users/${safeUserId}/covers`;
      case 'post':
        return `/ping/users/${safeUserId}/posts`;
    }
  }

  private getConfiguredClient(): { client: ImageKitClientLike; config: ImageKitConfig } {
    if (!this.client || !this.config.isConfigured) {
      throw new AppException({
        code: ApiErrorCode.INTERNAL_ERROR,
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'ImageKit media storage is not configured on this server',
      });
    }
    return { client: this.client, config: this.config };
  }

  getUploadAuth(userId: string, input: MediaAuthInput): MediaAuthResult {
    const { client, config } = this.getConfiguredClient();
    const folder = this.buildUserFolder(userId, input.purpose);
    const ext = path.extname(input.fileName).toLowerCase() || '.bin';
    const fileName = `${randomUUID()}${ext}`;

    const authParams = client.helper.getAuthenticationParameters();

    return {
      token: authParams.token,
      expire: authParams.expire,
      signature: authParams.signature,
      publicKey: config.publicKey,
      urlEndpoint: config.urlEndpoint,
      folder,
      fileName,
    };
  }

  async validateAndRegisterMedia(
    userId: string,
    input: MediaValidateInput,
  ): Promise<ValidatedMediaResult> {
    const { client, config } = this.getConfiguredClient();

    const isImage = IMAGE_MIME_SET.has(input.mimeType);
    const isVideo = VIDEO_MIME_SET.has(input.mimeType);
    if (!isImage && !isVideo) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Unsupported media MIME type',
      });
    }
    if (isVideo && input.purpose !== 'post') {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Only images are allowed for profile avatar or cover',
      });
    }

    let remoteFile: Awaited<ReturnType<ImageKitClientLike['files']['get']>>;
    try {
      remoteFile = await client.files.get(input.fileId);
    } catch {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Uploaded file was not found in ImageKit',
      });
    }

    const expectedFolder = this.buildUserFolder(userId, input.purpose);
    const remotePath = remoteFile.filePath ?? '';
    if (!remotePath.startsWith(`${expectedFolder}/`)) {
      throw new AppException({
        code: ApiErrorCode.FORBIDDEN,
        statusCode: HttpStatus.FORBIDDEN,
        message: 'You do not own this uploaded media file',
      });
    }

    const remoteUrl = remoteFile.url ?? input.url;
    if (!remoteUrl.startsWith(config.urlEndpoint)) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid ImageKit media URL',
      });
    }

    const actualSize = remoteFile.size ?? input.fileSize;
    const maxBytes = isVideo
      ? AUTH_CONSTANTS.VIDEO_MEDIA_MAX_BYTES
      : AUTH_CONSTANTS.IMAGE_MEDIA_MAX_BYTES;
    if (actualSize <= 0 || actualSize > maxBytes) {
      await client.files.delete(input.fileId).catch(() => null);
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: isVideo ? 'Video exceeds 50 MB limit' : 'Image exceeds 10 MB limit',
      });
    }

    const mediaType: PostMediaType = isVideo ? 'VIDEO' : 'IMAGE';
    const width = remoteFile.width ?? input.width ?? 0;
    const height = remoteFile.height ?? input.height ?? 0;

    const asset = await this.prisma.mediaAsset.upsert({
      where: { fileId: input.fileId },
      update: {
        url: remoteUrl,
        mimeType: input.mimeType,
        mediaType,
        fileSize: actualSize,
        width,
        height,
      },
      create: {
        fileId: input.fileId,
        uploaderId: userId,
        folder: expectedFolder,
        url: remoteUrl,
        mimeType: input.mimeType,
        mediaType,
        fileSize: actualSize,
        width,
        height,
      },
    });

    if (input.purpose === 'post') {
      const existingAttachment = await this.prisma.postAttachment.findUnique({
        where: { fileId: input.fileId },
        select: { id: true, uploaderId: true },
      });

      if (existingAttachment) {
        if (existingAttachment.uploaderId !== userId) {
          throw new AppException({
            code: ApiErrorCode.FORBIDDEN,
            statusCode: HttpStatus.FORBIDDEN,
            message: 'You do not own this attachment',
          });
        }
        return {
          id: existingAttachment.id,
          fileId: input.fileId,
          url: remoteUrl,
          mimeType: input.mimeType,
          mediaType,
          fileSize: actualSize,
          width,
          height,
        };
      }

      const attachment = await this.prisma.postAttachment.create({
        data: {
          uploaderId: userId,
          status: 'PENDING',
          objectKey: input.fileId,
          fileId: input.fileId,
          url: remoteUrl,
          mimeType: input.mimeType,
          mediaType,
          width,
          height,
          position: 0,
        },
        select: { id: true },
      });

      return {
        id: attachment.id,
        fileId: input.fileId,
        url: remoteUrl,
        mimeType: input.mimeType,
        mediaType,
        fileSize: actualSize,
        width,
        height,
      };
    }

    return {
      id: asset.id,
      fileId: input.fileId,
      url: remoteUrl,
      mimeType: input.mimeType,
      mediaType,
      fileSize: actualSize,
      width,
      height,
    };
  }

  async deleteMedia(userId: string, fileId: string): Promise<DeleteMediaResult> {
    const cleanFileId = fileId.trim();
    if (!cleanFileId) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid fileId',
      });
    }

    const [asset, attachment, userWithFile] = await Promise.all([
      this.prisma.mediaAsset.findUnique({
        where: { fileId: cleanFileId },
        select: { id: true, uploaderId: true },
      }),
      this.prisma.postAttachment.findUnique({
        where: { fileId: cleanFileId },
        select: { id: true, uploaderId: true },
      }),
      this.prisma.user.findFirst({
        where: {
          OR: [{ avatarFileId: cleanFileId }, { coverImageFileId: cleanFileId }],
        },
        select: { id: true, avatarFileId: true, coverImageFileId: true },
      }),
    ]);

    const ownerIds = [asset?.uploaderId, attachment?.uploaderId, userWithFile?.id].filter(
      (id): id is string => Boolean(id),
    );

    if (ownerIds.length === 0) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Media file not found',
      });
    }

    if (ownerIds.some((ownerId) => ownerId !== userId)) {
      throw new AppException({
        code: ApiErrorCode.FORBIDDEN,
        statusCode: HttpStatus.FORBIDDEN,
        message: 'You do not have permission to delete this media file',
      });
    }

    const { client } = this.getConfiguredClient();
    try {
      await client.files.delete(cleanFileId);
    } catch (error) {
      const isNotFound =
        error instanceof NotFoundError ||
        (typeof error === 'object' &&
          error !== null &&
          'status' in error &&
          (error as { status?: number }).status === 404);
      if (!isNotFound) {
        throw new AppException({
          code: ApiErrorCode.INTERNAL_ERROR,
          statusCode: HttpStatus.BAD_GATEWAY,
          message: 'Failed to delete file from ImageKit',
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (asset) {
        await tx.mediaAsset.delete({ where: { id: asset.id } });
      }
      if (attachment) {
        await tx.postAttachment.delete({ where: { id: attachment.id } });
      }
      if (userWithFile) {
        await tx.user.update({
          where: { id: userWithFile.id },
          data: {
            ...(userWithFile.avatarFileId === cleanFileId
              ? { avatarUrl: null, avatarFileId: null }
              : {}),
            ...(userWithFile.coverImageFileId === cleanFileId
              ? { coverImageUrl: null, coverImageFileId: null }
              : {}),
          },
        });
      }
    });

    return {
      deleted: true,
      fileId: cleanFileId,
    };
  }
}
