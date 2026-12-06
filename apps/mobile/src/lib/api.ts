import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  CreatePostResult,
  CreateReplyResult,
  DeleteMediaResult,
  DeletePostResult,
  DeleteReplyResult,
  FollowActionResult,
  GetPostResult,
  LoginResult,
  LogoutResult,
  MeResult,
  MediaAuthResult,
  MediaPurpose,
  PasswordResetConfirmResult,
  PasswordResetRequestResult,
  PostBookmarkResult,
  PostFeedResult,
  PostLikeResult,
  PostRepliesResult,
  PostRepostResult,
  PublicProfileResult,
  RegisterResult,
  SearchResult,
  SearchType,
  SendOtpResult,
  TrendingTagsResult,
  UpdateProfileResult,
  ValidatedMediaResult,
  VerifyEmailResult,
} from '@ping/shared';
import type {
  ConfirmPasswordResetInput,
  CreatePostInput,
  CreateReplyInput,
  LoginInput,
  RegisterInput,
  RequestPasswordResetInput,
  SendOtpInput,
  UpdateProfileInput,
  VerifyEmailInput,
} from '@ping/validation';
import { getSessionToken } from './secure-storage';

const API_BASE_URL =
  process.env['EXPO_PUBLIC_API_URL']?.replace(/\/$/, '') || 'http://10.0.2.2:4000';

export class MobileApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: ApiErrorResponse['error']['details'];
  readonly retryAfterSeconds?: number;

  constructor(status: number, payload: ApiErrorResponse['error']) {
    super(payload.message);
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
    this.retryAfterSeconds = payload.retryAfterSeconds;
  }
}

async function mobileFetch<T>(
  path: string,
  init: RequestInit = {},
  authenticated = false,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Ping-Client': 'mobile',
    ...(init.headers as Record<string, string> | undefined),
  };

  if (authenticated) {
    const token = await getSessionToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      signal: init.signal ?? controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new MobileApiError(408, {
        code: 'INTERNAL_ERROR' as ApiErrorResponse['error']['code'],
        message: 'Request timed out. Verify EXPO_PUBLIC_API_URL and network connectivity.',
      });
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  const json = (await response.json().catch(() => null)) as
    ApiSuccessResponse<T> | ApiErrorResponse | null;

  if (!response.ok || !json || !json.success) {
    const errorPayload =
      json && !json.success
        ? json.error
        : {
            code: 'INTERNAL_ERROR',
            message: 'Unable to reach Ping API. Verify EXPO_PUBLIC_API_URL and server status.',
          };
    throw new MobileApiError(response.status, errorPayload as ApiErrorResponse['error']);
  }

  return json.data;
}

export const mobileAuthApi = {
  register: (payload: RegisterInput) =>
    mobileFetch<RegisterResult>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendOtp: (payload: SendOtpInput) =>
    mobileFetch<SendOtpResult>('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyEmail: (payload: VerifyEmailInput) =>
    mobileFetch<VerifyEmailResult>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientType: 'mobile' }),
    }),

  login: (payload: LoginInput) =>
    mobileFetch<LoginResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientType: 'mobile' }),
    }),

  logout: () =>
    mobileFetch<LogoutResult>(
      '/auth/logout',
      {
        method: 'POST',
      },
      true,
    ),

  me: () =>
    mobileFetch<MeResult>(
      '/auth/me',
      {
        method: 'GET',
      },
      true,
    ),

  updateProfile: (payload: UpdateProfileInput) =>
    mobileFetch<UpdateProfileResult>(
      '/auth/profile',
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      true,
    ),

  requestPasswordReset: (payload: RequestPasswordResetInput) =>
    mobileFetch<PasswordResetRequestResult>('/auth/password-reset/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmPasswordReset: (payload: ConfirmPasswordResetInput) =>
    mobileFetch<PasswordResetConfirmResult>('/auth/password-reset/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      sp.set(key, String(val));
    }
  }
  return sp.toString();
}

export const mobilePostsApi = {
  getFeed: (cursor?: string | null, limit = 20, mode: 'discover' | 'following' = 'discover') =>
    mobileFetch<PostFeedResult>(
      `/feed?${buildQuery({ cursor, limit, mode })}`,
      { method: 'GET' },
      true,
    ),

  createPost: (payload: CreatePostInput) =>
    mobileFetch<CreatePostResult>(
      '/posts',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    ),

  getPost: (id: string) =>
    mobileFetch<GetPostResult>(`/posts/${encodeURIComponent(id)}`, { method: 'GET' }, true),

  deletePost: (id: string) =>
    mobileFetch<DeletePostResult>(`/posts/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  getUserPosts: (username: string, cursor?: string | null, limit = 20) =>
    mobileFetch<PostFeedResult>(
      `/users/${encodeURIComponent(username)}/posts?${buildQuery({ cursor, limit })}`,
      { method: 'GET' },
      true,
    ),

  getReplies: (postId: string, cursor?: string | null, limit = 20) =>
    mobileFetch<PostRepliesResult>(
      `/posts/${encodeURIComponent(postId)}/replies?${buildQuery({ cursor, limit })}`,
      { method: 'GET' },
      true,
    ),

  createReply: (postId: string, payload: CreateReplyInput) =>
    mobileFetch<CreateReplyResult>(
      `/posts/${encodeURIComponent(postId)}/replies`,
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    ),

  deleteReply: (replyId: string) =>
    mobileFetch<DeleteReplyResult>(
      `/replies/${encodeURIComponent(replyId)}`,
      { method: 'DELETE' },
      true,
    ),
};

export const mobileInteractionsApi = {
  like: (postId: string) =>
    mobileFetch<PostLikeResult>(
      `/posts/${encodeURIComponent(postId)}/like`,
      { method: 'POST' },
      true,
    ),

  unlike: (postId: string) =>
    mobileFetch<PostLikeResult>(
      `/posts/${encodeURIComponent(postId)}/like`,
      { method: 'DELETE' },
      true,
    ),

  repost: (postId: string) =>
    mobileFetch<PostRepostResult>(
      `/posts/${encodeURIComponent(postId)}/repost`,
      { method: 'POST' },
      true,
    ),

  undoRepost: (postId: string) =>
    mobileFetch<PostRepostResult>(
      `/posts/${encodeURIComponent(postId)}/repost`,
      { method: 'DELETE' },
      true,
    ),

  bookmark: (postId: string) =>
    mobileFetch<PostBookmarkResult>(
      `/posts/${encodeURIComponent(postId)}/bookmark`,
      { method: 'POST' },
      true,
    ),

  unbookmark: (postId: string) =>
    mobileFetch<PostBookmarkResult>(
      `/posts/${encodeURIComponent(postId)}/bookmark`,
      { method: 'DELETE' },
      true,
    ),
};

export const mobileUsersApi = {
  getProfile: (username: string) =>
    mobileFetch<PublicProfileResult>(
      `/users/${encodeURIComponent(username)}`,
      { method: 'GET' },
      true,
    ),

  follow: (username: string) =>
    mobileFetch<FollowActionResult>(
      `/users/${encodeURIComponent(username)}/follow`,
      { method: 'POST' },
      true,
    ),

  unfollow: (username: string) =>
    mobileFetch<FollowActionResult>(
      `/users/${encodeURIComponent(username)}/follow`,
      { method: 'DELETE' },
      true,
    ),
};

export const mobileSearchApi = {
  search: (params: { q: string; type: SearchType; cursor?: string | null; limit?: number }) =>
    mobileFetch<SearchResult>(
      `/search?${buildQuery({
        q: params.q,
        type: params.type,
        cursor: params.cursor,
        limit: params.limit ?? 20,
      })}`,
      { method: 'GET' },
      true,
    ),

  trendingTags: (prefix?: string, limit = 10) =>
    mobileFetch<TrendingTagsResult>(
      `/search/trending-tags?${buildQuery({ prefix, limit })}`,
      { method: 'GET' },
      true,
    ),
};

export interface MobileImageAssetInput {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  width?: number;
  height?: number;
}

const IMAGEKIT_UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

function resolveMimeAndName(asset: MobileImageAssetInput): { mimeType: string; fileName: string } {
  const rawMime = asset.mimeType?.toLowerCase() ?? '';
  const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
  let mimeType = allowedMimes.has(rawMime) ? rawMime : '';

  const rawName = asset.fileName?.trim() || asset.uri.split('/').pop() || '';
  const lowerName = rawName.toLowerCase();

  if (!mimeType) {
    if (lowerName.endsWith('.png')) mimeType = 'image/png';
    else if (lowerName.endsWith('.webp')) mimeType = 'image/webp';
    else if (lowerName.endsWith('.avif')) mimeType = 'image/avif';
    else mimeType = 'image/jpeg';
  }

  const extMap: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/avif': '.avif',
  };
  const expectedExt = extMap[mimeType] ?? '.jpg';
  const baseName = rawName.replace(/\.[^.]+$/, '') || `ping_${Date.now()}`;
  const fileName = `${baseName}${expectedExt}`;

  return { mimeType, fileName };
}

export const mobileMediaApi = {
  getAuth: (payload: {
    purpose: MediaPurpose;
    mimeType: string;
    fileName: string;
    fileSize: number;
  }) =>
    mobileFetch<MediaAuthResult>(
      '/media/auth',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    ),

  validate: (payload: {
    purpose: MediaPurpose;
    fileId: string;
    url: string;
    mimeType: string;
    fileSize: number;
    width?: number;
    height?: number;
  }) =>
    mobileFetch<ValidatedMediaResult>(
      '/media/validate',
      { method: 'POST', body: JSON.stringify(payload) },
      true,
    ),

  deleteMedia: (fileId: string) =>
    mobileFetch<DeleteMediaResult>(
      `/media/${encodeURIComponent(fileId)}`,
      { method: 'DELETE' },
      true,
    ),

  uploadPostImage: async (asset: MobileImageAssetInput): Promise<ValidatedMediaResult> => {
    const { mimeType, fileName } = resolveMimeAndName(asset);
    const estimatedSize =
      typeof asset.fileSize === 'number' && asset.fileSize > 0 ? asset.fileSize : 1024;

    const auth = await mobileMediaApi.getAuth({
      purpose: 'post',
      mimeType,
      fileName,
      fileSize: estimatedSize,
    });

    const formData = new FormData();
    formData.append('file', {
      uri: asset.uri,
      name: auth.fileName,
      type: mimeType,
    } as unknown as Blob);
    formData.append('fileName', auth.fileName);
    formData.append('folder', auth.folder);
    formData.append('publicKey', auth.publicKey);
    formData.append('token', auth.token);
    formData.append('expire', String(auth.expire));
    formData.append('signature', auth.signature);
    formData.append('useUniqueFileName', 'false');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    let uploadRes: Response;
    try {
      uploadRes = await fetch(IMAGEKIT_UPLOAD_URL, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new MobileApiError(408, {
          code: 'INTERNAL_ERROR' as ApiErrorResponse['error']['code'],
          message: 'Image upload timed out. Please try again.',
        });
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }

    const uploadedJson = (await uploadRes.json().catch(() => null)) as {
      fileId?: string;
      url?: string;
      size?: number;
      width?: number;
      height?: number;
      message?: string;
    } | null;

    if (!uploadRes.ok || !uploadedJson?.fileId || !uploadedJson?.url) {
      throw new MobileApiError(uploadRes.status || 502, {
        code: 'INTERNAL_ERROR' as ApiErrorResponse['error']['code'],
        message: uploadedJson?.message || 'Failed to upload image to ImageKit.',
      });
    }

    return mobileMediaApi.validate({
      purpose: 'post',
      fileId: uploadedJson.fileId,
      url: uploadedJson.url,
      mimeType,
      fileSize: uploadedJson.size ?? estimatedSize,
      ...(typeof uploadedJson.width === 'number'
        ? { width: uploadedJson.width }
        : typeof asset.width === 'number'
          ? { width: asset.width }
          : {}),
      ...(typeof uploadedJson.height === 'number'
        ? { height: uploadedJson.height }
        : typeof asset.height === 'number'
          ? { height: asset.height }
          : {}),
    });
  },
};
