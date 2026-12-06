import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import {
  ApiErrorCode,
  type MeResult,
  type PublicProfileResult,
  type PublicUserProfileDto,
  type UpdateProfileResult,
  type UsernameAvailabilityResult,
} from '@ping/shared';
import { usernameSchema, type UpdateUserProfileInput } from '@ping/validation';
import { AuthService } from '../auth/auth.service';
import { AppException } from '../common/errors/app-exception';
import { MediaService } from '../media/media.service';
import { PrismaService } from '../prisma/prisma.service';

const PUBLIC_PROFILE_SELECT = {
  id: true,
  fullName: true,
  username: true,
  bio: true,
  avatarUrl: true,
  coverImageUrl: true,
  followersCount: true,
  followingCount: true,
  postsCount: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuthService) private readonly authService: AuthService,
    @Optional() @Inject(MediaService) private readonly mediaService?: MediaService,
  ) {}

  async getMyProfile(userId: string): Promise<MeResult> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }

    return {
      user: this.authService.toAuthUserDto(user),
    };
  }

  async updateMyProfile(
    userId: string,
    input: UpdateUserProfileInput,
  ): Promise<UpdateProfileResult> {
    if (input.username !== undefined) {
      const existingWithUsername = await this.prisma.user.findUnique({
        where: { username: input.username },
        select: { id: true },
      });

      if (existingWithUsername && existingWithUsername.id !== userId) {
        throw new AppException({
          code: ApiErrorCode.USERNAME_TAKEN,
          statusCode: HttpStatus.CONFLICT,
          message: 'This username is already taken',
          details: [{ field: 'username', message: 'This username is already taken' }],
        });
      }
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarFileId: true, coverImageFileId: true },
    });

    const normalizedBio =
      input.bio === undefined
        ? undefined
        : input.bio === null || input.bio === ''
          ? null
          : input.bio;

    const nextAvatarFileId =
      input.avatarUrl === null
        ? null
        : input.avatarFileId !== undefined
          ? input.avatarFileId
          : undefined;
    const nextCoverFileId =
      input.coverImageUrl === null
        ? null
        : input.coverImageFileId !== undefined
          ? input.coverImageFileId
          : undefined;

    const fileIdsToVerify = [nextAvatarFileId, nextCoverFileId].filter(
      (id): id is string => typeof id === 'string' && id.length > 0,
    );
    if (fileIdsToVerify.length > 0 && 'mediaAsset' in this.prisma && this.prisma.mediaAsset) {
      const ownedAssets = await this.prisma.mediaAsset.findMany({
        where: {
          fileId: { in: fileIdsToVerify },
          uploaderId: userId,
        },
        select: { fileId: true },
      });
      const ownedSet = new Set(ownedAssets.map((a) => a.fileId));
      for (const fileId of fileIdsToVerify) {
        if (!ownedSet.has(fileId)) {
          throw new AppException({
            code: ApiErrorCode.FORBIDDEN,
            statusCode: HttpStatus.FORBIDDEN,
            message: 'You do not have permission to use the referenced media file',
          });
        }
      }
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.username !== undefined ? { username: input.username } : {}),
        ...(normalizedBio !== undefined ? { bio: normalizedBio } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
        ...(nextAvatarFileId !== undefined ? { avatarFileId: nextAvatarFileId } : {}),
        ...(input.coverImageUrl !== undefined ? { coverImageUrl: input.coverImageUrl } : {}),
        ...(nextCoverFileId !== undefined ? { coverImageFileId: nextCoverFileId } : {}),
        profileCompleted: true,
      },
    });

    if (this.mediaService && existingUser) {
      if (
        existingUser.avatarFileId &&
        nextAvatarFileId !== undefined &&
        nextAvatarFileId !== existingUser.avatarFileId
      ) {
        await this.mediaService.deleteMedia(userId, existingUser.avatarFileId).catch(() => null);
      }
      if (
        existingUser.coverImageFileId &&
        nextCoverFileId !== undefined &&
        nextCoverFileId !== existingUser.coverImageFileId
      ) {
        await this.mediaService
          .deleteMedia(userId, existingUser.coverImageFileId)
          .catch(() => null);
      }
    }

    return {
      user: this.authService.toAuthUserDto(updatedUser),
    };
  }

  async checkUsernameAvailability(
    rawUsername: string,
    currentUserId?: string,
  ): Promise<UsernameAvailabilityResult> {
    const parsed = usernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      return {
        username: rawUsername.trim().toLowerCase(),
        available: false,
        reason: parsed.error.issues[0]?.message ?? 'Invalid username',
      };
    }

    const existing = await this.prisma.user.findUnique({
      where: { username: parsed.data },
      select: { id: true },
    });

    const available = !existing || (currentUserId !== undefined && existing.id === currentUserId);

    return {
      username: parsed.data,
      available,
      ...(available ? {} : { reason: 'This username is already taken' }),
    };
  }

  async getPublicProfile(rawUsername: string, viewerUserId?: string): Promise<PublicProfileResult> {
    const parsed = usernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Profile not found',
      });
    }

    const user = await this.prisma.user.findFirst({
      where: {
        username: parsed.data,
        isEmailVerified: true,
      },
      select: PUBLIC_PROFILE_SELECT,
    });

    if (!user) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Profile not found',
      });
    }

    const profile: PublicUserProfileDto = {
      id: user.id,
      fullName: user.fullName,
      username: user.username,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      coverImageUrl: user.coverImageUrl,
      followersCount: user.followersCount,
      followingCount: user.followingCount,
      postsCount: user.postsCount,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };

    const isOwner = viewerUserId !== undefined && viewerUserId === user.id;
    let isFollowing = false;

    if (viewerUserId && !isOwner) {
      const relation = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerUserId,
            followingId: user.id,
          },
        },
        select: { id: true },
      });
      isFollowing = Boolean(relation);
    }

    return {
      profile,
      isOwner,
      isFollowing,
    };
  }
}
