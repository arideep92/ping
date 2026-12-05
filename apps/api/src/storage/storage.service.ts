import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable } from '@nestjs/common';
import { loadStorageConfig, type StorageConfig } from '../config/env';

export type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

const MIME_TO_EXT: Record<SupportedImageMime, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export interface PresignPutObjectInput {
  objectKey: string;
  mimeType: SupportedImageMime;
  fileSize: number;
  expiresIn?: number;
}

@Injectable()
export class StorageService {
  private readonly config: StorageConfig;
  private readonly s3Client: S3Client;

  constructor() {
    this.config = loadStorageConfig();
    this.s3Client = new S3Client({
      region: this.config.region,
      ...(this.config.endpoint ? { endpoint: this.config.endpoint } : {}),
      credentials: {
        accessKeyId: this.config.accessKeyId,
        secretAccessKey: this.config.secretAccessKey,
      },
      // R2 and custom S3-compatible endpoints work reliably with path-style or virtual-hosted;
      // forcePathStyle when a custom endpoint is configured unless explicitly S3.
      forcePathStyle: Boolean(this.config.endpoint) && this.config.provider !== 'r2',
    });
  }

  buildPostMediaKey(userId: string, mimeType: SupportedImageMime): string {
    const ext = MIME_TO_EXT[mimeType];
    const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    return `posts/${safeUserId}/${randomUUID()}.${ext}`;
  }

  getPublicUrl(objectKey: string): string {
    const cleanKey = objectKey.replace(/^\/+/, '');
    return `${this.config.publicBaseUrl}/${cleanKey}`;
  }

  async createPresignedUploadUrl(input: PresignPutObjectInput): Promise<string> {
    const expiresIn = input.expiresIn ?? 120;
    const command = new PutObjectCommand({
      Bucket: this.config.bucket,
      Key: input.objectKey,
      ContentType: input.mimeType,
      ContentLength: input.fileSize,
    });

    return getSignedUrl(this.s3Client, command, { expiresIn });
  }

  async verifyObjectExists(objectKey: string): Promise<boolean> {
    try {
      await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.config.bucket,
          Key: objectKey,
        }),
      );
      return true;
    } catch (error) {
      const status =
        typeof error === 'object' && error !== null && '$metadata' in error
          ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
          : undefined;
      const name =
        typeof error === 'object' && error !== null && 'name' in error
          ? String((error as { name?: unknown }).name)
          : '';

      if (status === 404 || name === 'NotFound' || name === 'NoSuchKey') {
        return false;
      }
      throw error;
    }
  }

  async deleteObject(objectKey: string): Promise<void> {
    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.config.bucket,
        Key: objectKey,
      }),
    );
  }
}
