import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  LoginResult,
  LogoutResult,
  MeResult,
  PasswordResetConfirmResult,
  PasswordResetRequestResult,
  PublicProfileResult,
  RegisterResult,
  SendOtpResult,
  UpdateProfileResult,
  UsernameAvailabilityResult,
  VerifyEmailResult,
} from '@ping/shared';
import type {
  ConfirmPasswordResetInput,
  LoginInput,
  RegisterInput,
  RequestPasswordResetInput,
  SendOtpInput,
  UpdateProfileInput,
  UpdateUserProfileInput,
  VerifyEmailInput,
} from '@ping/validation';

const API_BASE_URL =
  process.env['NEXT_PUBLIC_API_URL']?.replace(/\/$/, '') || 'http://localhost:4000';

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
  const response = await fetch(`${API_BASE_URL}${path}`, {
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
