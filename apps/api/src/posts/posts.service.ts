import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import {
  AUTH_CONSTANTS,
  ApiErrorCode,
  type CreatePostResult,
  type DeletePostResult,
  type GetPostResult,
  type LinkPreviewMetadata,
  type PostDto,
  type PostFeedResult,
  type PostMediaType,
  type RepostAttributionDto,
} from '@ping/shared';
import {
  usernameSchema,
  type CreatePostInput,
  type PostPaginationQueryInput,
} from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { LinkPreviewService } from './link-preview.service';

export const POST_SELECT = {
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
  attachments: {
    orderBy: { position: 'asc' as const },
    select: {
      id: true,
      url: true,
      mimeType: true,
      width: true,
      height: true,
      altText: true,
      position: true,
      createdAt: true,
    },
  },
  linkPreview: {
    select: {
      id: true,
      url: true,
      title: true,
      description: true,
      imageUrl: true,
      siteName: true,
      createdAt: true,
    },
  },
} as const;

export type SelectedPost = {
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
  attachments: Array<{
    id: string;
    url: string;
    mimeType: string;
    width: number;
    height: number;
    altText: string | null;
    position: number;
    createdAt: Date;
  }>;
  linkPreview: {
    id: string;
    url: string;
    title: string;
    description: string | null;
    imageUrl: string | null;
    siteName: string | null;
    createdAt: Date;
  } | null;
};

@Injectable()
export class PostsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(LinkPreviewService)
    private readonly linkPreviewService?: LinkPreviewService,
    @Optional()
    @Inject(StorageService)
    private readonly storageService?: StorageService,
  ) {}

  async hydratePosts(
    posts: SelectedPost[],
    viewerUserId?: string,
    repostMap?: Map<string, RepostAttributionDto>,
  ): Promise<PostDto[]> {
    if (posts.length === 0) {
      return [];
    }

    let likedSet = new Set<string>();
    let repostedSet = new Set<string>();
    let bookmarkedSet = new Set<string>();

    if (viewerUserId) {
      const postIds = posts.map((p) => p.id);
      const [likes, reposts, bookmarks] = await Promise.all([
        this.prisma.postLike.findMany({
          where: { userId: viewerUserId, postId: { in: postIds } },
          select: { postId: true },
        }),
        this.prisma.postRepost.findMany({
          where: { userId: viewerUserId, postId: { in: postIds } },
          select: { postId: true },
        }),
        this.prisma.bookmark.findMany({
          where: { userId: viewerUserId, postId: { in: postIds } },
          select: { postId: true },
        }),
      ]);

      likedSet = new Set(likes.map((l) => l.postId));
      repostedSet = new Set(reposts.map((r) => r.postId));
      bookmarkedSet = new Set(bookmarks.map((b) => b.postId));
    }

    return posts.map((post) => {
      const repostedBy = repostMap?.get(post.id);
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
        attachments: post.attachments.map((att) => ({
          id: att.id,
          url: att.url,
          mimeType: att.mimeType,
          width: att.width,
          height: att.height,
          altText: att.altText,
          position: att.position,
          createdAt: att.createdAt.toISOString(),
        })),
        linkPreview: post.linkPreview
          ? {
              id: post.linkPreview.id,
              url: post.linkPreview.url,
              title: post.linkPreview.title,
              description: post.linkPreview.description,
              imageUrl: post.linkPreview.imageUrl,
              siteName: post.linkPreview.siteName,
              createdAt: post.linkPreview.createdAt.toISOString(),
            }
          : null,
        likesCount: post.likesCount,
        repliesCount: post.repliesCount,
        repostsCount: post.repostsCount,
        isLiked: likedSet.has(post.id),
        isReposted: repostedSet.has(post.id),
        isBookmarked: bookmarkedSet.has(post.id),
        ...(repostedBy ? { repostedBy } : {}),
        isOwner: viewerUserId !== undefined && viewerUserId === post.authorId,
        createdAt: post.createdAt.toISOString(),
        updatedAt: post.updatedAt.toISOString(),
      };
    });
  }

  async createPost(authorId: string, input: CreatePostInput): Promise<CreatePostResult> {
    const mediaItems = input.media ?? [];

    const attachmentMap = new Map<string, string | null>();
    for (const att of input.attachments ?? []) {
      if (!attachmentMap.has(att.id)) {
        attachmentMap.set(att.id, att.altText?.trim() || null);
      }
    }
    for (const id of input.attachmentIds ?? []) {
      if (!attachmentMap.has(id)) {
        attachmentMap.set(id, null);
      }
    }

    const attachmentEntries = Array.from(attachmentMap.entries()).map(([id, altText]) => ({
      id,
      altText,
    }));

    if (attachmentEntries.length > AUTH_CONSTANTS.POST_MAX_MEDIA) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: `A post can have at most ${AUTH_CONSTANTS.POST_MAX_MEDIA} attachments`,
      });
    }

    let resolvedPreview: LinkPreviewMetadata | null = null;
    if (input.linkPreviewUrl && this.linkPreviewService) {
      resolvedPreview = await this.linkPreviewService.unfurl(input.linkPreviewUrl);
    }

    if (attachmentEntries.length > 0) {
      const ids = attachmentEntries.map((entry) => entry.id);
      const existingAttachments = await this.prisma.postAttachment.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          uploaderId: true,
          postId: true,
          status: true,
          objectKey: true,
        },
      });

      if (existingAttachments.length !== ids.length) {
        throw new AppException({
          code: ApiErrorCode.NOT_FOUND,
          statusCode: HttpStatus.NOT_FOUND,
          message: 'One or more attachments were not found',
        });
      }

      for (const att of existingAttachments) {
        if (att.uploaderId !== authorId) {
          throw new AppException({
            code: ApiErrorCode.FORBIDDEN,
            statusCode: HttpStatus.FORBIDDEN,
            message: 'You do not have permission to attach one or more images',
          });
        }
        if (att.postId !== null || att.status === 'READY') {
          throw new AppException({
            code: ApiErrorCode.VALIDATION_ERROR,
            statusCode: HttpStatus.BAD_REQUEST,
            message: 'One or more attachments are already attached to another post',
          });
        }
      }

      if (this.storageService) {
        const checks = await Promise.all(
          existingAttachments.map((att) => this.storageService!.verifyObjectExists(att.objectKey)),
        );
        if (checks.some((exists) => !exists)) {
          throw new AppException({
            code: ApiErrorCode.VALIDATION_ERROR,
            statusCode: HttpStatus.BAD_REQUEST,
            message: 'Uploaded image was not found in storage. Please re-upload.',
          });
        }
      }
    }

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
          ...(resolvedPreview
            ? {
                linkPreview: {
                  create: {
                    url: resolvedPreview.url,
                    title: resolvedPreview.title,
                    description: resolvedPreview.description,
                    imageUrl: resolvedPreview.imageUrl,
                    siteName: resolvedPreview.siteName,
                  },
                },
              }
            : {}),
        },
        select: { id: true },
      });

      for (let idx = 0; idx < attachmentEntries.length; idx += 1) {
        const entry = attachmentEntries[idx]!;
        await tx.postAttachment.update({
          where: { id: entry.id },
          data: {
            postId: post.id,
            status: 'READY',
            position: idx,
            altText: entry.altText,
          },
        });
      }

      await tx.user.update({
        where: { id: authorId },
        data: { postsCount: { increment: 1 } },
      });

      return tx.post.findUniqueOrThrow({
        where: { id: post.id },
        select: POST_SELECT,
      });
    });

    const [hydrated] = await this.hydratePosts([created as SelectedPost], authorId);
    return { post: hydrated! };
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

    const [hydrated] = await this.hydratePosts([post as SelectedPost], viewerUserId);
    return { post: hydrated! };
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
      select: { id: true, fullName: true, username: true },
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
        deletedAt: null,
        author: { isEmailVerified: true },
        OR: [{ authorId: user.id }, { reposts: { some: { userId: user.id } } }],
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: POST_SELECT,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = (hasMore ? rows.slice(0, query.limit) : rows) as SelectedPost[];
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const repostMap = new Map<string, RepostAttributionDto>();
    for (const row of pageRows) {
      if (row.authorId !== user.id) {
        repostMap.set(row.id, {
          id: user.id,
          fullName: user.fullName,
          username: user.username,
        });
      }
    }

    const items = await this.hydratePosts(pageRows, viewerUserId, repostMap);

    return {
      items,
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
        deletedAt: null,
        author: { isEmailVerified: true },
        OR: [{ authorId: { in: authorIds } }, { reposts: { some: { userId: { in: authorIds } } } }],
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        ...POST_SELECT,
        reposts: {
          where: { userId: { in: authorIds } },
          orderBy: { createdAt: 'desc' as const },
          take: 1,
          select: {
            user: {
              select: { id: true, fullName: true, username: true },
            },
          },
        },
      },
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const authorSet = new Set(authorIds);
    const repostMap = new Map<string, RepostAttributionDto>();
    for (const row of pageRows) {
      const repostEntry = (row as { reposts?: Array<{ user: RepostAttributionDto }> }).reposts?.[0];
      if (!authorSet.has(row.authorId) && repostEntry) {
        repostMap.set(row.id, repostEntry.user);
      }
    }

    const items = await this.hydratePosts(pageRows as unknown as SelectedPost[], userId, repostMap);

    return {
      items,
      nextCursor,
      hasMore,
    };
  }
}
