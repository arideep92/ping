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
  RATE_LIMITED = 'RATE_LIMITED',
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
  avatarFileId?: string | null;
  coverImageUrl: string | null;
  coverImageFileId?: string | null;
  followersCount: number;
  followingCount: number;
  postsCount?: number;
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
  avatarFileId?: string | null;
  coverImageUrl: string | null;
  coverImageFileId?: string | null;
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
  mediaFileId?: string | null;
  mediaType: PostMediaType;
  altText: string | null;
  position: number;
  createdAt: string;
}

export interface PostAttachmentDto {
  id: string;
  fileId?: string | null;
  url: string;
  mimeType: string;
  mediaType?: PostMediaType;
  width: number;
  height: number;
  altText: string | null;
  position: number;
  createdAt: string;
}

export type MediaPurpose = 'avatar' | 'cover' | 'post';

export interface MediaAuthResult {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
  folder: string;
  fileName: string;
}

export interface ValidatedMediaResult {
  id: string;
  fileId: string;
  url: string;
  mimeType: string;
  mediaType: PostMediaType;
  fileSize: number;
  width: number;
  height: number;
}

export interface DeleteMediaResult {
  deleted: boolean;
  fileId: string;
}

export interface PostLinkPreviewDto {
  id: string;
  url: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  siteName: string | null;
  createdAt: string;
}

export interface LinkPreviewMetadata {
  url: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  siteName: string | null;
}

export interface LinkPreviewResult {
  preview: LinkPreviewMetadata;
}

export interface PostAuthorDto {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
}

export interface RepostAttributionDto {
  id: string;
  fullName: string;
  username: string;
}

export interface PostDto {
  id: string;
  authorId: string;
  content: string;
  author: PostAuthorDto;
  media: PostMediaDto[];
  attachments: PostAttachmentDto[];
  linkPreview: PostLinkPreviewDto | null;
  likesCount: number;
  repliesCount: number;
  repostsCount: number;
  isLiked: boolean;
  isReposted: boolean;
  isBookmarked: boolean;
  repostedBy?: RepostAttributionDto;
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

export interface PostReplyDto {
  id: string;
  postId: string;
  parentReplyId: string | null;
  authorId: string;
  content: string;
  author: PostAuthorDto;
  isOwner: boolean;
  repliesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PostRepliesResult {
  items: PostReplyDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface UserReplyItemDto {
  id: string;
  postId: string;
  parentReplyId: string | null;
  content: string;
  createdAt: string;
  author: PostAuthorDto;
  post: {
    id: string;
    content: string;
    author: PostAuthorDto;
  };
}

export interface UserRepliesResult {
  items: UserReplyItemDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface CreateReplyResult {
  reply: PostReplyDto;
  postRepliesCount: number;
}

export interface GetReplyResult {
  reply: PostReplyDto;
}

export interface DeleteReplyResult {
  deleted: boolean;
  id: string;
  postId: string;
  postRepliesCount: number;
}

export interface PostLikeResult {
  liked: boolean;
  postId: string;
  likesCount: number;
}

export interface PostRepostResult {
  reposted: boolean;
  postId: string;
  repostsCount: number;
}

export interface PostBookmarkResult {
  bookmarked: boolean;
  postId: string;
}

export interface BookmarksListResult {
  items: PostDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export type NotificationEventType =
  'POST_LIKED' | 'POST_REPLIED' | 'POST_REPOSTED' | 'REPLY_REPLIED' | 'USER_FOLLOWED';

export interface NotificationEventPayload {
  type: NotificationEventType;
  actorId: string;
  recipientId: string;
  postId?: string;
  replyId?: string;
  createdAt: string;
}

export type NotificationType = 'LIKE' | 'REPLY' | 'REPOST' | 'FOLLOW' | 'REPLY_TO_REPLY';

export interface NotificationActorDto {
  id: string;
  fullName: string;
  username: string;
  avatarUrl: string | null;
}

export interface NotificationSnippetDto {
  id: string;
  content: string;
  deleted: boolean;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
  actor: NotificationActorDto;
  post: NotificationSnippetDto | null;
  reply: NotificationSnippetDto | null;
}

export interface NotificationsListResult {
  items: NotificationDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface NotificationUnreadCountResult {
  unreadCount: number;
}

export interface MarkNotificationReadResult {
  id: string;
  isRead: boolean;
  readAt: string | null;
  unreadCount: number;
}

export interface MarkAllNotificationsReadResult {
  updatedCount: number;
  unreadCount: number;
}

export interface DeleteNotificationResult {
  deleted: boolean;
  id: string;
  unreadCount: number;
}

export interface ClearNotificationsResult {
  deletedCount: number;
  unreadCount: number;
}

export interface NotificationPreferencesDto {
  likes: boolean;
  replies: boolean;
  reposts: boolean;
  follows: boolean;
}

export interface NotificationPreferencesResult {
  preferences: NotificationPreferencesDto;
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

export type SearchType = 'posts' | 'users' | 'tags';

export interface SearchUserDto {
  id: string;
  fullName: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  isEmailVerified: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing: boolean;
  isSelf: boolean;
}

export interface TrendingTagDto {
  tag: string;
  count: number;
}

export interface SearchResult {
  type: SearchType;
  query: string;
  posts: PostDto[];
  users: SearchUserDto[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface TrendingTagsResult {
  items: TrendingTagDto[];
}
