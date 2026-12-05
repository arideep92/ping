import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  ApiErrorCode,
  type BookmarksListResult,
  type PostBookmarkResult,
  type PostLikeResult,
  type PostRepostResult,
} from '@ping/shared';
import type { PostPaginationQueryInput } from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { InteractionEventsService } from '../notifications/interaction-events.service';
import { POST_SELECT, PostsService, type SelectedPost } from '../posts/posts.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InteractionsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PostsService) private readonly postsService: PostsService,
    @Inject(InteractionEventsService)
    private readonly interactionEvents: InteractionEventsService,
  ) {}

  private async ensureActivePost(postId: string) {
    const post = await this.prisma.post.findFirst({
      where: {
        id: postId,
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      select: {
        id: true,
        authorId: true,
        likesCount: true,
        repostsCount: true,
      },
    });

    if (!post) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Post not found',
      });
    }

    return post;
  }

  async likePost(userId: string, postId: string): Promise<PostLikeResult> {
    const post = await this.ensureActivePost(postId);

    const { likesCount, insertedCount } = await this.prisma.$transaction(async (tx) => {
      const inserted = await tx.postLike.createMany({
        data: [{ userId, postId }],
        skipDuplicates: true,
      });

      if (inserted.count === 1) {
        const updated = await tx.post.update({
          where: { id: postId },
          data: { likesCount: { increment: 1 } },
          select: { likesCount: true },
        });
        return { likesCount: updated.likesCount, insertedCount: 1 };
      }

      const current = await tx.post.findUnique({
        where: { id: postId },
        select: { likesCount: true },
      });
      return { likesCount: current?.likesCount ?? post.likesCount, insertedCount: 0 };
    });

    if (insertedCount === 1) {
      await this.interactionEvents.emitInteraction({
        type: 'POST_LIKED',
        actorId: userId,
        recipientId: post.authorId,
        postId,
        createdAt: new Date().toISOString(),
      });
    }

    return {
      liked: true,
      postId,
      likesCount,
    };
  }

  async unlikePost(userId: string, postId: string): Promise<PostLikeResult> {
    const post = await this.ensureActivePost(postId);

    const likesCount = await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.postLike.deleteMany({
        where: { userId, postId },
      });

      if (deleted.count > 0) {
        await tx.post.updateMany({
          where: { id: postId, likesCount: { gt: 0 } },
          data: { likesCount: { decrement: 1 } },
        });
      }

      const current = await tx.post.findUnique({
        where: { id: postId },
        select: { likesCount: true },
      });
      return current?.likesCount ?? post.likesCount;
    });

    return {
      liked: false,
      postId,
      likesCount,
    };
  }

  async getLikeStatus(postId: string, viewerUserId?: string): Promise<PostLikeResult> {
    const post = await this.ensureActivePost(postId);

    if (!viewerUserId) {
      return {
        liked: false,
        postId,
        likesCount: post.likesCount,
      };
    }

    const existing = await this.prisma.postLike.findUnique({
      where: { userId_postId: { userId: viewerUserId, postId } },
      select: { id: true },
    });

    return {
      liked: Boolean(existing),
      postId,
      likesCount: post.likesCount,
    };
  }

  async repostPost(userId: string, postId: string): Promise<PostRepostResult> {
    const post = await this.ensureActivePost(postId);

    const { repostsCount, insertedCount } = await this.prisma.$transaction(async (tx) => {
      const inserted = await tx.postRepost.createMany({
        data: [{ userId, postId }],
        skipDuplicates: true,
      });

      if (inserted.count === 1) {
        const updated = await tx.post.update({
          where: { id: postId },
          data: { repostsCount: { increment: 1 } },
          select: { repostsCount: true },
        });
        return { repostsCount: updated.repostsCount, insertedCount: 1 };
      }

      const current = await tx.post.findUnique({
        where: { id: postId },
        select: { repostsCount: true },
      });
      return { repostsCount: current?.repostsCount ?? post.repostsCount, insertedCount: 0 };
    });

    if (insertedCount === 1) {
      await this.interactionEvents.emitInteraction({
        type: 'POST_REPOSTED',
        actorId: userId,
        recipientId: post.authorId,
        postId,
        createdAt: new Date().toISOString(),
      });
    }

    return {
      reposted: true,
      postId,
      repostsCount,
    };
  }

  async undoRepost(userId: string, postId: string): Promise<PostRepostResult> {
    const post = await this.ensureActivePost(postId);

    const repostsCount = await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.postRepost.deleteMany({
        where: { userId, postId },
      });

      if (deleted.count > 0) {
        await tx.post.updateMany({
          where: { id: postId, repostsCount: { gt: 0 } },
          data: { repostsCount: { decrement: 1 } },
        });
      }

      const current = await tx.post.findUnique({
        where: { id: postId },
        select: { repostsCount: true },
      });
      return current?.repostsCount ?? post.repostsCount;
    });

    return {
      reposted: false,
      postId,
      repostsCount,
    };
  }

  async getRepostStatus(postId: string, viewerUserId?: string): Promise<PostRepostResult> {
    const post = await this.ensureActivePost(postId);

    if (!viewerUserId) {
      return {
        reposted: false,
        postId,
        repostsCount: post.repostsCount,
      };
    }

    const existing = await this.prisma.postRepost.findUnique({
      where: { userId_postId: { userId: viewerUserId, postId } },
      select: { id: true },
    });

    return {
      reposted: Boolean(existing),
      postId,
      repostsCount: post.repostsCount,
    };
  }

  async bookmarkPost(userId: string, postId: string): Promise<PostBookmarkResult> {
    await this.ensureActivePost(postId);

    await this.prisma.bookmark.createMany({
      data: [{ userId, postId }],
      skipDuplicates: true,
    });

    return {
      bookmarked: true,
      postId,
    };
  }

  async removeBookmark(userId: string, postId: string): Promise<PostBookmarkResult> {
    await this.ensureActivePost(postId);

    await this.prisma.bookmark.deleteMany({
      where: { userId, postId },
    });

    return {
      bookmarked: false,
      postId,
    };
  }

  async getBookmarks(
    userId: string,
    query: PostPaginationQueryInput,
  ): Promise<BookmarksListResult> {
    const rows = await this.prisma.bookmark.findMany({
      where: {
        userId,
        post: {
          deletedAt: null,
          author: { isEmailVerified: true },
        },
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        post: {
          select: POST_SELECT,
        },
      },
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const posts = pageRows.map((row) => row.post as SelectedPost);
    const items = await this.postsService.hydratePosts(posts, userId);

    return {
      items,
      nextCursor,
      hasMore,
    };
  }
}
