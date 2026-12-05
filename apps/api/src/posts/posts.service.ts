import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  ApiErrorCode,
  type CreatePostResult,
  type DeletePostResult,
  type GetPostResult,
  type PostDto,
  type PostFeedResult,
  type PostMediaType,
  type PostRepliesResult,
} from '@ping/shared';
import {
  usernameSchema,
  type CreatePostInput,
  type PostPaginationQueryInput,
} from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { PrismaService } from '../prisma/prisma.service';

const POST_SELECT = {
  id: true,
  authorId: true,
  content: true,
  likesCount: true,
  repliesCount: true,
  repostsCount: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      fullName: true,
      username: true,
      avatarUrl: true,
    },
  },
  media: {
    orderBy: { position: 'asc' as const },
    select: {
      id: true,
      mediaUrl: true,
      mediaType: true,
      altText: true,
      position: true,
      createdAt: true,
    },
  },
} as const;

type SelectedPost = {
  id: string;
  authorId: string;
  content: string;
  likesCount: number;
  repliesCount: number;
  repostsCount: number;
  createdAt: Date;
  updatedAt: Date;
  author: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
  };
  media: Array<{
    id: string;
    mediaUrl: string;
    mediaType: PostMediaType;
    altText: string | null;
    position: number;
    createdAt: Date;
  }>;
};

@Injectable()
export class PostsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private toPostDto(post: SelectedPost, viewerUserId?: string): PostDto {
    return {
      id: post.id,
      authorId: post.authorId,
      content: post.content,
      author: {
        id: post.author.id,
        fullName: post.author.fullName,
        username: post.author.username,
        avatarUrl: post.author.avatarUrl,
      },
      media: post.media.map((item) => ({
        id: item.id,
        mediaUrl: item.mediaUrl,
        mediaType: item.mediaType,
        altText: item.altText,
        position: item.position,
        createdAt: item.createdAt.toISOString(),
      })),
      likesCount: post.likesCount,
      repliesCount: post.repliesCount,
      repostsCount: post.repostsCount,
      isOwner: viewerUserId !== undefined && viewerUserId === post.authorId,
      createdAt: post.createdAt.toISOString(),
      updatedAt: post.updatedAt.toISOString(),
    };
  }

  async createPost(authorId: string, input: CreatePostInput): Promise<CreatePostResult> {
    const mediaItems = input.media ?? [];

    const created = await this.prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          authorId,
          content: input.content,
          ...(mediaItems.length > 0
            ? {
                media: {
                  create: mediaItems.map((item, idx) => ({
                    mediaUrl: item.mediaUrl,
                    mediaType: item.mediaType,
                    altText: item.altText ?? null,
                    position: idx,
                  })),
                },
              }
            : {}),
        },
        select: POST_SELECT,
      });

      await tx.user.update({
        where: { id: authorId },
        data: { postsCount: { increment: 1 } },
      });

      return post;
    });

    return {
      post: this.toPostDto(created as SelectedPost, authorId),
    };
  }

  async getPostById(postId: string, viewerUserId?: string): Promise<GetPostResult> {
    const post = await this.prisma.post.findFirst({
      where: {
        id: postId,
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      select: POST_SELECT,
    });

    if (!post) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Post not found',
      });
    }

    return {
      post: this.toPostDto(post as SelectedPost, viewerUserId),
    };
  }

  async deletePost(userId: string, postId: string): Promise<DeletePostResult> {
    const existing = await this.prisma.post.findFirst({
      where: {
        id: postId,
        deletedAt: null,
      },
      select: {
        id: true,
        authorId: true,
      },
    });

    if (!existing) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Post not found',
      });
    }

    if (existing.authorId !== userId) {
      throw new AppException({
        code: ApiErrorCode.FORBIDDEN,
        statusCode: HttpStatus.FORBIDDEN,
        message: 'You can only delete your own posts',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.post.updateMany({
        where: {
          id: postId,
          authorId: userId,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      if (result.count === 1) {
        await tx.user.updateMany({
          where: { id: userId, postsCount: { gt: 0 } },
          data: { postsCount: { decrement: 1 } },
        });
      }
    });

    return {
      deleted: true,
      id: postId,
    };
  }

  async getUserPosts(
    rawUsername: string,
    query: PostPaginationQueryInput,
    viewerUserId?: string,
  ): Promise<PostFeedResult> {
    const parsed = usernameSchema.safeParse(rawUsername);
    if (!parsed.success) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }

    const user = await this.prisma.user.findFirst({
      where: {
        username: parsed.data,
        isEmailVerified: true,
      },
      select: { id: true },
    });

    if (!user) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }

    const rows = await this.prisma.post.findMany({
      where: {
        authorId: user.id,
        deletedAt: null,
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: POST_SELECT,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    return {
      items: pageRows.map((row) => this.toPostDto(row as SelectedPost, viewerUserId)),
      nextCursor,
      hasMore,
    };
  }

  async getHomeFeed(userId: string, query: PostPaginationQueryInput): Promise<PostFeedResult> {
    const following = await this.prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });

    const authorIds = [userId, ...following.map((f) => f.followingId)];

    const rows = await this.prisma.post.findMany({
      where: {
        authorId: { in: authorIds },
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: POST_SELECT,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    return {
      items: pageRows.map((row) => this.toPostDto(row as SelectedPost, userId)),
      nextCursor,
      hasMore,
    };
  }

  async getPostReplies(
    postId: string,
    _query: PostPaginationQueryInput,
  ): Promise<PostRepliesResult> {
    const exists = await this.prisma.post.findFirst({
      where: {
        id: postId,
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      select: { id: true },
    });

    if (!exists) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Post not found',
      });
    }

    // Prepared structure for the upcoming replies milestone
    return {
      items: [],
      nextCursor: null,
      hasMore: false,
    };
  }
}
