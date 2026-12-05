import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  ApiErrorCode,
  type FollowActionResult,
  type FollowListResult,
  type FollowStatusResult,
  type FollowUserSummaryDto,
} from '@ping/shared';
import { usernameSchema, type FollowPaginationQueryInput } from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { InteractionEventsService } from '../notifications/interaction-events.service';
import { PrismaService } from '../prisma/prisma.service';

const SUMMARY_USER_SELECT = {
  id: true,
  fullName: true,
  username: true,
  bio: true,
  avatarUrl: true,
  followersCount: true,
  followingCount: true,
} as const;

const TARGET_USER_SELECT = {
  id: true,
  username: true,
  fullName: true,
  followersCount: true,
  followingCount: true,
} as const;

@Injectable()
export class FollowService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(InteractionEventsService)
    private readonly interactionEvents: InteractionEventsService,
  ) {}

  async followUser(followerId: string, rawTargetUsername: string): Promise<FollowActionResult> {
    const target = await this.findVerifiedTargetByUsername(rawTargetUsername);

    if (target.id === followerId) {
      throw new AppException({
        code: ApiErrorCode.CANNOT_FOLLOW_SELF,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'You cannot follow yourself',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const inserted = await tx.follow.createMany({
        data: [{ followerId, followingId: target.id }],
        skipDuplicates: true,
      });

      if (inserted.count === 1) {
        await tx.user.update({
          where: { id: target.id },
          data: { followersCount: { increment: 1 } },
        });
        await tx.user.update({
          where: { id: followerId },
          data: { followingCount: { increment: 1 } },
        });
      }

      const [updatedTarget, updatedCurrent] = await Promise.all([
        tx.user.findUnique({
          where: { id: target.id },
          select: { followersCount: true },
        }),
        tx.user.findUnique({
          where: { id: followerId },
          select: { followingCount: true },
        }),
      ]);

      return {
        insertedCount: inserted.count,
        followersCount: updatedTarget?.followersCount ?? target.followersCount,
        followingCount: updatedCurrent?.followingCount ?? 0,
      };
    });

    if (result.insertedCount === 1) {
      await this.interactionEvents.emitInteraction({
        type: 'USER_FOLLOWED',
        actorId: followerId,
        recipientId: target.id,
        createdAt: new Date().toISOString(),
      });
    }

    return {
      following: true,
      targetUsername: target.username,
      followersCount: result.followersCount,
      followingCount: result.followingCount,
    };
  }

  async unfollowUser(followerId: string, rawTargetUsername: string): Promise<FollowActionResult> {
    const target = await this.findVerifiedTargetByUsername(rawTargetUsername);

    if (target.id === followerId) {
      throw new AppException({
        code: ApiErrorCode.CANNOT_FOLLOW_SELF,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'You cannot unfollow yourself',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.follow.deleteMany({
        where: {
          followerId,
          followingId: target.id,
        },
      });

      if (deleted.count > 0) {
        await tx.user.updateMany({
          where: { id: target.id, followersCount: { gt: 0 } },
          data: { followersCount: { decrement: 1 } },
        });
        await tx.user.updateMany({
          where: { id: followerId, followingCount: { gt: 0 } },
          data: { followingCount: { decrement: 1 } },
        });
      }

      const [updatedTarget, updatedCurrent] = await Promise.all([
        tx.user.findUnique({
          where: { id: target.id },
          select: { followersCount: true },
        }),
        tx.user.findUnique({
          where: { id: followerId },
          select: { followingCount: true },
        }),
      ]);

      return {
        followersCount: updatedTarget?.followersCount ?? target.followersCount,
        followingCount: updatedCurrent?.followingCount ?? 0,
      };
    });

    return {
      following: false,
      targetUsername: target.username,
      followersCount: result.followersCount,
      followingCount: result.followingCount,
    };
  }

  async getFollowStatus(
    rawTargetUsername: string,
    viewerUserId?: string,
  ): Promise<FollowStatusResult> {
    const target = await this.findVerifiedTargetByUsername(rawTargetUsername);

    if (!viewerUserId) {
      return {
        username: target.username,
        following: false,
        followedBy: false,
        isSelf: false,
        followersCount: target.followersCount,
        followingCount: target.followingCount,
      };
    }

    if (viewerUserId === target.id) {
      return {
        username: target.username,
        following: false,
        followedBy: false,
        isSelf: true,
        followersCount: target.followersCount,
        followingCount: target.followingCount,
      };
    }

    const [forward, reverse] = await Promise.all([
      this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerUserId,
            followingId: target.id,
          },
        },
        select: { id: true },
      }),
      this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: target.id,
            followingId: viewerUserId,
          },
        },
        select: { id: true },
      }),
    ]);

    return {
      username: target.username,
      following: Boolean(forward),
      followedBy: Boolean(reverse),
      isSelf: false,
      followersCount: target.followersCount,
      followingCount: target.followingCount,
    };
  }

  async getFollowers(
    rawTargetUsername: string,
    query: FollowPaginationQueryInput,
    viewerUserId?: string,
  ): Promise<FollowListResult> {
    const target = await this.findVerifiedTargetByUsername(rawTargetUsername);

    const rows = await this.prisma.follow.findMany({
      where: {
        followingId: target.id,
        follower: { isEmailVerified: true },
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        createdAt: true,
        follower: { select: SUMMARY_USER_SELECT },
      },
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const viewerFollowingSet = await this.getViewerFollowingSet(
      viewerUserId,
      pageRows.map((row) => row.follower.id),
    );

    const items: FollowUserSummaryDto[] = pageRows.map((row) => ({
      id: row.follower.id,
      fullName: row.follower.fullName,
      username: row.follower.username,
      bio: row.follower.bio,
      avatarUrl: row.follower.avatarUrl,
      followersCount: row.follower.followersCount,
      followingCount: row.follower.followingCount,
      isFollowing: viewerFollowingSet.has(row.follower.id),
      isSelf: viewerUserId !== undefined && viewerUserId === row.follower.id,
      followedAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      nextCursor,
      hasMore,
      profile: {
        username: target.username,
        fullName: target.fullName,
        followersCount: target.followersCount,
        followingCount: target.followingCount,
      },
    };
  }

  async getFollowing(
    rawTargetUsername: string,
    query: FollowPaginationQueryInput,
    viewerUserId?: string,
  ): Promise<FollowListResult> {
    const target = await this.findVerifiedTargetByUsername(rawTargetUsername);

    const rows = await this.prisma.follow.findMany({
      where: {
        followerId: target.id,
        following: { isEmailVerified: true },
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        createdAt: true,
        following: { select: SUMMARY_USER_SELECT },
      },
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const viewerFollowingSet = await this.getViewerFollowingSet(
      viewerUserId,
      pageRows.map((row) => row.following.id),
    );

    const items: FollowUserSummaryDto[] = pageRows.map((row) => ({
      id: row.following.id,
      fullName: row.following.fullName,
      username: row.following.username,
      bio: row.following.bio,
      avatarUrl: row.following.avatarUrl,
      followersCount: row.following.followersCount,
      followingCount: row.following.followingCount,
      isFollowing: viewerFollowingSet.has(row.following.id),
      isSelf: viewerUserId !== undefined && viewerUserId === row.following.id,
      followedAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      nextCursor,
      hasMore,
      profile: {
        username: target.username,
        fullName: target.fullName,
        followersCount: target.followersCount,
        followingCount: target.followingCount,
      },
    };
  }

  async getMyFollowers(
    userId: string,
    query: FollowPaginationQueryInput,
  ): Promise<FollowListResult> {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true },
    });
    if (!me) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }
    return this.getFollowers(me.username, query, userId);
  }

  async getMyFollowing(
    userId: string,
    query: FollowPaginationQueryInput,
  ): Promise<FollowListResult> {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true },
    });
    if (!me) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }
    return this.getFollowing(me.username, query, userId);
  }

  private async findVerifiedTargetByUsername(rawUsername: string) {
    const parsed = usernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }

    const target = await this.prisma.user.findFirst({
      where: {
        username: parsed.data,
        isEmailVerified: true,
      },
      select: TARGET_USER_SELECT,
    });

    if (!target) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }

    return target;
  }

  private async getViewerFollowingSet(
    viewerUserId: string | undefined,
    targetUserIds: string[],
  ): Promise<Set<string>> {
    if (!viewerUserId || targetUserIds.length === 0) {
      return new Set();
    }

    const relations = await this.prisma.follow.findMany({
      where: {
        followerId: viewerUserId,
        followingId: { in: targetUserIds },
      },
      select: { followingId: true },
    });

    return new Set(relations.map((rel) => rel.followingId));
  }
}
