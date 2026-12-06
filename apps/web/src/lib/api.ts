import {
  ApiErrorCode,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  BookmarksListResult,
  ClearNotificationsResult,
  CreatePostResult,
  CreateReplyResult,
  DeleteMediaResult,
  DeleteNotificationResult,
  DeletePostResult,
  DeleteReplyResult,
  FollowActionResult,
  FollowListResult,
  FollowStatusResult,
  GetPostResult,
  GetReplyResult,
  LinkPreviewResult,
  LoginResult,
  LogoutResult,
  MarkAllNotificationsReadResult,
  MarkNotificationReadResult,
  MediaAuthResult,
  MediaPurpose,
  MeResult,
  NotificationPreferencesResult,
  NotificationsListResult,
  NotificationUnreadCountResult,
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
  UserRepliesResult,
  UsernameAvailabilityResult,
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
  UpdateNotificationPreferencesInput,
  UpdateProfileInput,
  UpdateUserProfileInput,
  VerifyEmailInput,
} from '@ping/validation';

const CONFIGURED_API_URL = process.env['NEXT_PUBLIC_API_URL']?.trim().replace(/\/$/, '') || '';

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const browserHost = window.location.hostname;
    const isBrowserLocal = browserHost === 'localhost' || browserHost === '127.0.0.1';

    if (!CONFIGURED_API_URL) {
      return `${window.location.protocol}//${browserHost}:4000`;
    }

    try {
      const parsed = new URL(CONFIGURED_API_URL);
      const isConfiguredLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (isConfiguredLocal && !isBrowserLocal) {
        const portPart = parsed.port ? `:${parsed.port}` : '';
        return `${window.location.protocol}//${browserHost}${portPart}`;
      }
      return CONFIGURED_API_URL;
    } catch {
      return `${window.location.protocol}//${browserHost}:4000`;
    }
  }

  return CONFIGURED_API_URL || 'http://localhost:4000';
}

export const API_BASE_URL = CONFIGURED_API_URL || 'http://localhost:4000';

export class ApiClientError extends Error {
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

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const json = (await response.json().catch(() => null)) as
    ApiSuccessResponse<T> | ApiErrorResponse | null;

  if (!response.ok || !json || !json.success) {
    const errorPayload =
      json && !json.success
        ? json.error
        : {
            code: 'INTERNAL_ERROR',
            message: 'Unable to reach Ping servers. Please try again.',
          };
    throw new ApiClientError(response.status, errorPayload as ApiErrorResponse['error']);
  }

  return json.data;
}

export const authApi = {
  register: (payload: RegisterInput) =>
    apiFetch<RegisterResult>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendOtp: (payload: SendOtpInput) =>
    apiFetch<SendOtpResult>('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyEmail: (payload: VerifyEmailInput) =>
    apiFetch<VerifyEmailResult>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientType: 'web' }),
    }),

  login: (payload: LoginInput) =>
    apiFetch<LoginResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...payload, clientType: 'web' }),
    }),

  logout: () =>
    apiFetch<LogoutResult>('/auth/logout', {
      method: 'POST',
    }),

  me: () =>
    apiFetch<MeResult>('/auth/me', {
      method: 'GET',
      cache: 'no-store',
    }),

  updateProfile: (payload: UpdateProfileInput) =>
    apiFetch<UpdateProfileResult>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  requestPasswordReset: (payload: RequestPasswordResetInput) =>
    apiFetch<PasswordResetRequestResult>('/auth/password-reset/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  confirmPasswordReset: (payload: ConfirmPasswordResetInput) =>
    apiFetch<PasswordResetConfirmResult>('/auth/password-reset/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const usersApi = {
  me: () =>
    apiFetch<MeResult>('/users/me', {
      method: 'GET',
      cache: 'no-store',
    }),

  updateMe: (payload: UpdateUserProfileInput) =>
    apiFetch<UpdateProfileResult>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getPublicProfile: (username: string) =>
    apiFetch<PublicProfileResult>(`/users/${encodeURIComponent(username)}`, {
      method: 'GET',
      cache: 'no-store',
    }),

  checkUsername: (username: string) =>
    apiFetch<UsernameAvailabilityResult>(
      `/users/check-username?username=${encodeURIComponent(username)}`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    ),
};

function buildPaginationQuery(cursor?: string | null, limit = 20): string {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  if (cursor) {
    params.set('cursor', cursor);
  }
  return params.toString();
}

export const followApi = {
  follow: (username: string) =>
    apiFetch<FollowActionResult>(`/users/${encodeURIComponent(username)}/follow`, {
      method: 'POST',
    }),

  unfollow: (username: string) =>
    apiFetch<FollowActionResult>(`/users/${encodeURIComponent(username)}/follow`, {
      method: 'DELETE',
    }),

  getStatus: (username: string) =>
    apiFetch<FollowStatusResult>(`/users/${encodeURIComponent(username)}/follow-status`, {
      method: 'GET',
      cache: 'no-store',
    }),

  getFollowers: (username: string, cursor?: string | null, limit = 20) =>
    apiFetch<FollowListResult>(
      `/users/${encodeURIComponent(username)}/followers?${buildPaginationQuery(cursor, limit)}`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    ),

  getFollowing: (username: string, cursor?: string | null, limit = 20) =>
    apiFetch<FollowListResult>(
      `/users/${encodeURIComponent(username)}/following?${buildPaginationQuery(cursor, limit)}`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    ),

  getMyFollowers: (cursor?: string | null, limit = 20) =>
    apiFetch<FollowListResult>(`/users/me/followers?${buildPaginationQuery(cursor, limit)}`, {
      method: 'GET',
      cache: 'no-store',
    }),

  getMyFollowing: (cursor?: string | null, limit = 20) =>
    apiFetch<FollowListResult>(`/users/me/following?${buildPaginationQuery(cursor, limit)}`, {
      method: 'GET',
      cache: 'no-store',
    }),
};

export function resolveMediaUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  const normalized = url.startsWith('/') ? url : `/${url}`;
  return `${getApiBaseUrl()}${normalized}`;
}

export const mediaApi = {
  getAuth: (payload: {
    purpose: MediaPurpose;
    mimeType: string;
    fileName: string;
    fileSize: number;
  }) =>
    apiFetch<MediaAuthResult>('/media/auth', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  validate: (payload: {
    purpose: MediaPurpose;
    fileId: string;
    url: string;
    mimeType: string;
    fileSize: number;
    width?: number;
    height?: number;
  }) =>
    apiFetch<ValidatedMediaResult>('/media/validate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  delete: (fileId: string) =>
    apiFetch<DeleteMediaResult>(`/media/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    }),
};

export const postsApi = {
  create: (payload: CreatePostInput) =>
    apiFetch<CreatePostResult>('/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLinkPreview: (url: string) =>
    apiFetch<LinkPreviewResult>(`/posts/link-preview?url=${encodeURIComponent(url)}`, {
      method: 'GET',
      cache: 'no-store',
    }),

  getById: (id: string) =>
    apiFetch<GetPostResult>(`/posts/${encodeURIComponent(id)}`, {
      method: 'GET',
      cache: 'no-store',
    }),

  delete: (id: string) =>
    apiFetch<DeletePostResult>(`/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getUserPosts: (username: string, cursor?: string | null, limit = 20) =>
    apiFetch<PostFeedResult>(
      `/users/${encodeURIComponent(username)}/posts?${buildPaginationQuery(cursor, limit)}`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    ),

  getUserReplies: (username: string, cursor?: string | null, limit = 20) =>
    apiFetch<UserRepliesResult>(
      `/users/${encodeURIComponent(username)}/replies?${buildPaginationQuery(cursor, limit)}`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    ),

  getFeed: (cursor?: string | null, limit = 20, mode: 'discover' | 'following' = 'discover') => {
    const query = buildPaginationQuery(cursor, limit);
    return apiFetch<PostFeedResult>(`/feed?${query}&mode=${mode}`, {
      method: 'GET',
      cache: 'no-store',
    });
  },

  getReplies: (id: string, cursor?: string | null, limit = 20) =>
    apiFetch<PostRepliesResult>(
      `/posts/${encodeURIComponent(id)}/replies?${buildPaginationQuery(cursor, limit)}`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    ),
};

export const interactionsApi = {
  like: (postId: string) =>
    apiFetch<PostLikeResult>(`/posts/${encodeURIComponent(postId)}/like`, {
      method: 'POST',
    }),

  unlike: (postId: string) =>
    apiFetch<PostLikeResult>(`/posts/${encodeURIComponent(postId)}/like`, {
      method: 'DELETE',
    }),

  getLikeStatus: (postId: string) =>
    apiFetch<PostLikeResult>(`/posts/${encodeURIComponent(postId)}/like-status`, {
      method: 'GET',
      cache: 'no-store',
    }),

  repost: (postId: string) =>
    apiFetch<PostRepostResult>(`/posts/${encodeURIComponent(postId)}/repost`, {
      method: 'POST',
    }),

  undoRepost: (postId: string) =>
    apiFetch<PostRepostResult>(`/posts/${encodeURIComponent(postId)}/repost`, {
      method: 'DELETE',
    }),

  getRepostStatus: (postId: string) =>
    apiFetch<PostRepostResult>(`/posts/${encodeURIComponent(postId)}/repost-status`, {
      method: 'GET',
      cache: 'no-store',
    }),

  bookmark: (postId: string) =>
    apiFetch<PostBookmarkResult>(`/posts/${encodeURIComponent(postId)}/bookmark`, {
      method: 'POST',
    }),

  removeBookmark: (postId: string) =>
    apiFetch<PostBookmarkResult>(`/posts/${encodeURIComponent(postId)}/bookmark`, {
      method: 'DELETE',
    }),

  getBookmarks: (cursor?: string | null, limit = 20) =>
    apiFetch<BookmarksListResult>(`/bookmarks?${buildPaginationQuery(cursor, limit)}`, {
      method: 'GET',
      cache: 'no-store',
    }),

  createReply: (postId: string, payload: CreateReplyInput) =>
    apiFetch<CreateReplyResult>(`/posts/${encodeURIComponent(postId)}/replies`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReply: (replyId: string) =>
    apiFetch<GetReplyResult>(`/replies/${encodeURIComponent(replyId)}`, {
      method: 'GET',
      cache: 'no-store',
    }),

  replyToReply: (replyId: string, payload: CreateReplyInput) =>
    apiFetch<CreateReplyResult>(`/replies/${encodeURIComponent(replyId)}/replies`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteReply: (replyId: string) =>
    apiFetch<DeleteReplyResult>(`/replies/${encodeURIComponent(replyId)}`, {
      method: 'DELETE',
    }),
};

export const notificationsApi = {
  list: (cursor?: string | null, limit = 20) =>
    apiFetch<NotificationsListResult>(`/notifications?${buildPaginationQuery(cursor, limit)}`, {
      method: 'GET',
      cache: 'no-store',
    }),

  unreadCount: () =>
    apiFetch<NotificationUnreadCountResult>('/notifications/unread-count', {
      method: 'GET',
      cache: 'no-store',
    }),

  markRead: (id: string) =>
    apiFetch<MarkNotificationReadResult>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),

  markAllRead: () =>
    apiFetch<MarkAllNotificationsReadResult>('/notifications/read-all', {
      method: 'PATCH',
    }),

  deleteOne: (id: string) =>
    apiFetch<DeleteNotificationResult>(`/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  clearAll: () =>
    apiFetch<ClearNotificationsResult>('/notifications', {
      method: 'DELETE',
    }),

  getPreferences: () =>
    apiFetch<NotificationPreferencesResult>('/notifications/preferences', {
      method: 'GET',
      cache: 'no-store',
    }),

  updatePreferences: (payload: UpdateNotificationPreferencesInput) =>
    apiFetch<NotificationPreferencesResult>('/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const searchApi = {
  search: (params: { q: string; type?: SearchType; cursor?: string | null; limit?: number }) => {
    const sp = new URLSearchParams();
    sp.set('q', params.q);
    if (params.type) sp.set('type', params.type);
    if (params.cursor) sp.set('cursor', params.cursor);
    sp.set('limit', String(params.limit ?? 20));
    return apiFetch<SearchResult>(`/search?${sp.toString()}`, {
      method: 'GET',
      cache: 'no-store',
    });
  },

  getTrendingTags: (params?: { prefix?: string; limit?: number }) => {
    const sp = new URLSearchParams();
    if (params?.prefix) sp.set('prefix', params.prefix);
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return apiFetch<TrendingTagsResult>(`/search/trending-tags${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      cache: 'no-store',
    });
  },
};
