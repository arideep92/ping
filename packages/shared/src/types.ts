export enum ApiErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  ACCOUNT_NOT_VERIFIED = 'ACCOUNT_NOT_VERIFIED',
  EMAIL_TAKEN = 'EMAIL_TAKEN',
  USERNAME_TAKEN = 'USERNAME_TAKEN',
  INVALID_PHONE = 'INVALID_PHONE',
  OTP_INVALID = 'OTP_INVALID',
  OTP_EXPIRED = 'OTP_EXPIRED',
  OTP_MAX_ATTEMPTS = 'OTP_MAX_ATTEMPTS',
  OTP_RATE_LIMITED = 'OTP_RATE_LIMITED',
  OTP_COOLDOWN = 'OTP_COOLDOWN',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  CANNOT_FOLLOW_SELF = 'CANNOT_FOLLOW_SELF',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}

export type OtpPurpose = 'EMAIL_VERIFICATION' | 'PASSWORD_RESET';

export type SessionClientType = 'web' | 'mobile';

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    retryAfterSeconds?: number;
  };
  timestamp: string;
  path: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface AuthUserDto {
  id: string;
  fullName: string;
  username: string;
  email: string;
  phoneNumber: string;
  phoneCountryCode: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  bio: string | null;
  avatarUrl: string | null;
  coverImageUrl: string | null;
  followersCount: number;
  followingCount: number;
  profileCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUserProfileDto {
  id: string;
  fullName: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  coverImageUrl: string | null;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProfileResult {
  profile: PublicUserProfileDto;
  isOwner: boolean;
  isFollowing: boolean;
}

export interface FollowActionResult {
  following: boolean;
  targetUsername: string;
  followersCount: number;
  followingCount: number;
}

export interface FollowStatusResult {
  username: string;
  following: boolean;
  followedBy: boolean;
  isSelf: boolean;
  followersCount: number;
  followingCount: number;
}

export interface FollowUserSummaryDto {
  id: string;
  fullName: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  isSelf: boolean;
  followedAt: string;
}

export interface FollowListResult {
  items: FollowUserSummaryDto[];
  nextCursor: string | null;
  hasMore: boolean;
  profile: {
    username: string;
    fullName: string;
    followersCount: number;
    followingCount: number;
  };
}

export type PostMediaType = 'IMAGE' | 'VIDEO';

export interface PostMediaDto {
  id: string;
  mediaUrl: string;
  mediaType: PostMediaType;
  altText: string | null;
  position: number;
  createdAt: string;
}

export interface PostAuthorDto {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
}

export interface PostDto {
  id: string;
  authorId: string;
  content: string;
  author: PostAuthorDto;
  media: PostMediaDto[];
  likesCount: number;
  repliesCount: number;
  repostsCount: number;
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePostResult {
  post: PostDto;
}

export interface GetPostResult {
  post: PostDto;
}

export interface DeletePostResult {
  deleted: boolean;
  id: string;
}

export interface PostFeedResult {
  items: PostDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface PostRepliesResult {
  items: PostDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface UsernameAvailabilityResult {
  username: string;
  available: boolean;
  reason?: string;
}

export interface RegisterResult {
  user: AuthUserDto;
  verificationEmailSent: boolean;
  cooldownSeconds: number;
  message: string;
}

export interface SendOtpResult {
  sent: boolean;
  cooldownSeconds: number;
  expiresInSeconds: number;
  message: string;
}

export interface VerifyEmailResult {
  verified: boolean;
  user: AuthUserDto;
  sessionToken?: string;
  expiresAt?: string;
  message: string;
}

export interface LoginResult {
  user: AuthUserDto;
  sessionToken?: string;
  expiresAt: string;
}

export interface MeResult {
  user: AuthUserDto;
}

export interface LogoutResult {
  loggedOut: boolean;
}

export interface UpdateProfileResult {
  user: AuthUserDto;
}

export interface PasswordResetRequestResult {
  requested: boolean;
  message: string;
}

export interface PasswordResetConfirmResult {
  reset: boolean;
  message: string;
}
