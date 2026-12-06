'use client';

import { buildSrc, upload } from '@imagekit/javascript';
import { AUTH_CONSTANTS, type MediaPurpose, type ValidatedMediaResult } from '@ping/shared';
import { mediaApi } from './api';

const IMAGE_MIME_SET = new Set<string>(AUTH_CONSTANTS.ALLOWED_IMAGE_MIME_TYPES);
const VIDEO_MIME_SET = new Set<string>(AUTH_CONSTANTS.ALLOWED_VIDEO_MIME_TYPES);

const MIME_TO_EXTENSIONS: Record<string, readonly string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'image/avif': ['.avif'],
  'video/mp4': ['.mp4'],
  'video/webm': ['.webm'],
};

export function validateClientMediaFile(
  file: File,
  purpose: MediaPurpose,
): { ok: true; isVideo: boolean } | { ok: false; message: string } {
  const mime = file.type.toLowerCase();
  const isImage = IMAGE_MIME_SET.has(mime);
  const isVideo = VIDEO_MIME_SET.has(mime);

  if (!isImage && !isVideo) {
    return {
      ok: false,
      message:
        purpose === 'post'
          ? 'Unsupported file type. Allowed: JPEG, PNG, WebP, AVIF, MP4, WebM.'
          : 'Unsupported file type. Allowed: JPEG, PNG, WebP, AVIF.',
    };
  }

  if (isVideo && purpose !== 'post') {
    return {
      ok: false,
      message: 'Profile avatar and cover must be an image (JPEG, PNG, WebP, or AVIF).',
    };
  }

  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  const allowedExts = MIME_TO_EXTENSIONS[mime] ?? [];
  if (!ext || !allowedExts.includes(ext)) {
    return {
      ok: false,
      message: `File extension "${ext || 'none'}" does not match ${mime}.`,
    };
  }

  const maxBytes = isVideo
    ? AUTH_CONSTANTS.VIDEO_MEDIA_MAX_BYTES
    : AUTH_CONSTANTS.IMAGE_MEDIA_MAX_BYTES;
  if (file.size <= 0) {
    return { ok: false, message: 'Selected file is empty.' };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      message: isVideo ? 'Video must be 50 MB or smaller.' : 'Image must be 10 MB or smaller.',
    };
  }

  return { ok: true, isVideo };
}

export async function uploadFileToImageKit(
  file: File,
  purpose: MediaPurpose,
  onProgress?: (percent: number) => void,
): Promise<ValidatedMediaResult> {
  const check = validateClientMediaFile(file, purpose);
  if (!check.ok) {
    throw new Error(check.message);
  }

  const auth = await mediaApi.getAuth({
    purpose,
    mimeType: file.type.toLowerCase(),
    fileName: file.name,
    fileSize: file.size,
  });

  const uploaded = await upload({
    file,
    fileName: auth.fileName,
    folder: auth.folder,
    publicKey: auth.publicKey,
    token: auth.token,
    expire: auth.expire,
    signature: auth.signature,
    useUniqueFileName: false,
    onProgress: (event: ProgressEvent) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((event.loaded * 100) / event.total)));
      }
    },
  });

  if (!uploaded.fileId || !uploaded.url) {
    throw new Error('ImageKit upload did not return file metadata.');
  }

  const validated = await mediaApi.validate({
    purpose,
    fileId: uploaded.fileId,
    url: uploaded.url,
    mimeType: file.type.toLowerCase(),
    fileSize: uploaded.size ?? file.size,
    ...(typeof uploaded.width === 'number' ? { width: uploaded.width } : {}),
    ...(typeof uploaded.height === 'number' ? { height: uploaded.height } : {}),
  });

  if (onProgress) {
    onProgress(100);
  }

  return validated;
}

export function getOptimizedImageUrl(
  url: string,
  options: { width?: number; height?: number; quality?: number } = {},
): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'ik.imagekit.io') {
      return url;
    }
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2) {
      return url;
    }
    const urlEndpoint = `${parsed.origin}/${segments[0]}`;
    const path = `/${segments.slice(1).join('/')}`;

    return buildSrc({
      urlEndpoint,
      src: path,
      transformation: [
        {
          ...(options.width ? { width: options.width } : {}),
          ...(options.height ? { height: options.height } : {}),
          ...(options.width && options.height ? { crop: 'maintain_ratio' } : {}),
          quality: options.quality ?? 80,
          format: 'auto',
        },
      ],
    });
  } catch {
    return url;
  }
}
