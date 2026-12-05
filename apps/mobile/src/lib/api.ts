import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  LoginResult,
  LogoutResult,
  MeResult,
  PasswordResetConfirmResult,
  PasswordResetRequestResult,
  RegisterResult,
  SendOtpResult,
  UpdateProfileResult,
  VerifyEmailResult,
} from '@ping/shared';
import type {
  ConfirmPasswordResetInput,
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

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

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
