import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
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
  type UserRepliesResult,
} from '@ping/shared';
import {
  usernameSchema,
  type CreatePostInput,
  type PostPaginationQueryInput,
} from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { MediaService } from '../media/media.service';
import { PrismaService } from '../prisma/prisma.service';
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
      mediaFileId: true,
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
      fileId: true,
      url: true,
      mimeType: true,
      mediaType: true,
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
    mediaFileId?: string | null;
    mediaType: PostMediaType;
    altText: string | null;
    position: number;
    createdAt: Date;
  }>;
  attachments: Array<{
    id: string;
    fileId?: string | null;
    url: string;
    mimeType: string;
    mediaType?: PostMediaType;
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
  private readonly logger = new Logger(PostsService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(LinkPreviewService)
    private readonly linkPreviewService?: LinkPreviewService,
    @Optional()
    @Inject(MediaService)
    private readonly mediaService?: MediaService,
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
          mediaFileId: item.mediaFileId ?? null,
          mediaType: item.mediaType,
          altText: item.altText,
          position: item.position,
          createdAt: item.createdAt.toISOString(),
        })),
        attachments: post.attachments.map((att) => ({
          id: att.id,
          fileId: att.fileId ?? null,
          url: att.url,
          mimeType: att.mimeType,
          mediaType: att.mediaType ?? 'IMAGE',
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

    if (mediaItems.length + attachmentEntries.length > AUTH_CONSTANTS.POST_MAX_MEDIA) {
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
                    mediaFileId: item.mediaFileId ?? null,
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
        const claimed = await tx.postAttachment.updateMany({
          where: {
            id: entry.id,
            uploaderId: authorId,
            postId: null,
            status: { not: 'READY' },
          },
          data: {
            postId: post.id,
            status: 'READY',
            position: idx,
            altText: entry.altText,
          },
        });
        if (claimed.count !== 1) {
          throw new AppException({
            code: ApiErrorCode.VALIDATION_ERROR,
            statusCode: HttpStatus.BAD_REQUEST,
            message: 'One or more attachments are no longer available for this post',
          });
        }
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

    const [attachments, mediaRows] = await Promise.all([
      this.prisma.postAttachment.findMany({
        where: { postId },
        select: { id: true, fileId: true },
      }),
      this.prisma.postMedia?.findMany
        ? this.prisma.postMedia.findMany({
            where: { postId },
            select: { mediaFileId: true },
          })
        : Promise.resolve([]),
    ]);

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

    const fileIds = Array.from(
      new Set([
        ...attachments.map((a) => a.fileId).filter((id): id is string => Boolean(id)),
        ...mediaRows.map((m) => m.mediaFileId).filter((id): id is string => Boolean(id)),
      ]),
    );

    if (this.mediaService && fileIds.length > 0) {
      const results = await Promise.allSettled(
        fileIds.map((fileId) => this.mediaService!.deleteMedia(userId, fileId)),
      );
      for (const res of results) {
        if (res.status === 'rejected') {
          const msg = res.reason instanceof Error ? res.reason.message : String(res.reason);
          this.logger.warn(`Failed to purge ImageKit file on post deletion (${postId}): ${msg}`);
        }
      }
    }

    if (attachments.length > 0) {
      await this.prisma.postAttachment.deleteMany({
        where: { postId },
      });
    }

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

  async getUserReplies(
    rawUsername: string,
    query: PostPaginationQueryInput,
  ): Promise<UserRepliesResult> {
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
      select: {
        id: true,
        fullName: true,
        username: true,
        avatarUrl: true,
      },
    });

    if (!user) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'User not found',
      });
    }

    const rows = await this.prisma.postReply.findMany({
      where: {
        authorId: user.id,
        deletedAt: null,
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
        postId: true,
        parentReplyId: true,
        content: true,
        createdAt: true,
        post: {
          select: {
            id: true,
            content: true,
            author: {
              select: {
                id: true,
                fullName: true,
                username: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    return {
      items: pageRows.map((row) => ({
        id: row.id,
        postId: row.postId,
        parentReplyId: row.parentReplyId,
        content: row.content,
        createdAt: row.createdAt.toISOString(),
        author: {
          id: user.id,
          fullName: user.fullName,
          username: user.username,
          avatarUrl: user.avatarUrl,
        },
        post: {
          id: row.post.id,
          content: row.post.content,
          author: {
            id: row.post.author.id,
            fullName: row.post.author.fullName,
            username: row.post.author.username,
            avatarUrl: row.post.author.avatarUrl,
          },
        },
      })),
      nextCursor,
      hasMore,
    };
  }

  async getHomeFeed(userId: string, query: PostPaginationQueryInput): Promise<PostFeedResult> {
    const following = await this.prisma.follow.findMany({
      where: { followerId: userId },
      select: { followingId: true },
    });

    const followingIds = following.map((f) => f.followingId);
    const authorIds = [userId, ...followingIds];

    if (query.mode === 'following') {
      return this.getFollowingOnlyFeed(userId, authorIds, query);
    }

    const decoded = this.decodeFeedCursor(query.cursor);
    const seed = decoded?.seed ?? randomBytes(4).readUInt32BE(0);
    const offset = decoded?.offset ?? 0;
    const discoveryPoolSize = 200;

    const postWithRepostSelect = {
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
    };

    const [followedPool, recentPublicPool, popularPublicPool, olderPublicPool, creatorAffinity] =
      await Promise.all([
        this.prisma.post.findMany({
          where: {
            deletedAt: null,
            author: { isEmailVerified: true },
            OR: [
              { authorId: { in: authorIds } },
              { reposts: { some: { userId: { in: authorIds } } } },
            ],
          },
          take: discoveryPoolSize,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: postWithRepostSelect,
        }),
        this.prisma.post.findMany({
          where: {
            deletedAt: null,
            author: { isEmailVerified: true },
          },
          take: discoveryPoolSize,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: postWithRepostSelect,
        }),
        this.prisma.post.findMany({
          where: {
            deletedAt: null,
            author: { isEmailVerified: true },
          },
          take: 80,
          orderBy: [
            { likesCount: 'desc' },
            { repliesCount: 'desc' },
            { repostsCount: 'desc' },
            { createdAt: 'desc' },
          ],
          select: postWithRepostSelect,
        }),
        this.prisma.post.findMany({
          where: {
            deletedAt: null,
            author: { isEmailVerified: true },
          },
          take: 60,
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: postWithRepostSelect,
        }),
        this.buildCreatorAffinityMap(userId),
      ]);

    type CandidateRow = SelectedPost & {
      reposts?: Array<{ user: RepostAttributionDto }>;
    };

    const candidateMap = new Map<string, CandidateRow>();
    for (const row of [
      ...followedPool,
      ...recentPublicPool,
      ...popularPublicPool,
      ...olderPublicPool,
    ]) {
      if (!candidateMap.has(row.id)) {
        candidateMap.set(row.id, row as unknown as CandidateRow);
      }
    }

    const followingSet = new Set(followingIds);
    const authorSet = new Set(authorIds);
    const nowMs = Date.now();

    const scored = Array.from(candidateMap.values()).map((row) => {
      const ageHours = Math.max(0, (nowMs - row.createdAt.getTime()) / (1000 * 60 * 60));
      const recencyScore = 2.2 / (1 + ageHours / 12);
      const engagement = row.likesCount * 2 + row.repliesCount * 3 + row.repostsCount * 3;
      const popularityScore = Math.log1p(Math.max(0, engagement)) * 0.5;
      const isFollowed = followingSet.has(row.authorId);
      const hasFollowedRepost =
        !authorSet.has(row.authorId) && Boolean(row.reposts && row.reposts.length > 0);
      const followBoost = isFollowed || hasFollowedRepost ? 1.85 : 0;
      const affinityBoost = Math.min(creatorAffinity.get(row.authorId) ?? 0, 6) * 0.25;
      const randomJitter = this.seededUnitScore(seed, userId, row.id) * 1.35;
      const selfPenalty = row.authorId === userId ? -0.35 : 0;

      return {
        row,
        score:
          recencyScore + popularityScore + followBoost + affinityBoost + randomJitter + selfPenalty,
      };
    });

    scored.sort((a, b) => b.score - a.score);

    // Greedy creator diversity pass: avoid consecutive posts from the same creator
    const diversified: CandidateRow[] = [];
    const remaining = [...scored];
    let lastAuthorId: string | null = null;

    while (remaining.length > 0) {
      let pickIdx = remaining.findIndex((item) => item.row.authorId !== lastAuthorId);
      if (pickIdx === -1) {
        pickIdx = 0;
      }
      const [picked] = remaining.splice(pickIdx, 1);
      if (picked) {
        diversified.push(picked.row);
        lastAuthorId = picked.row.authorId;
      }
    }

    const pageRows = diversified.slice(offset, offset + query.limit);
    const hasMore = offset + pageRows.length < diversified.length;
    const nextCursor = hasMore ? this.encodeFeedCursor(seed, offset + pageRows.length) : null;

    const repostMap = new Map<string, RepostAttributionDto>();
    for (const row of pageRows) {
      const repostEntry = row.reposts?.[0];
      if (!authorSet.has(row.authorId) && repostEntry) {
        repostMap.set(row.id, repostEntry.user);
      }
    }

    const items = await this.hydratePosts(pageRows, userId, repostMap);

    return {
      items,
      nextCursor,
      hasMore,
    };
  }

  private async getFollowingOnlyFeed(
    userId: string,
    authorIds: string[],
    query: PostPaginationQueryInput,
  ): Promise<PostFeedResult> {
    const rows = await this.prisma.post.findMany({
      where: {
        deletedAt: null,
        author: { isEmailVerified: true },
        OR: [{ authorId: { in: authorIds } }, { reposts: { some: { userId: { in: authorIds } } } }],
      },
      take: query.limit + 1,
      ...(query.cursor && !query.cursor.startsWith('feed_v1:')
        ? { cursor: { id: query.cursor }, skip: 1 }
        : {}),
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

  private async buildCreatorAffinityMap(userId: string): Promise<Map<string, number>> {
    const affinity = new Map<string, number>();
    const addWeight = (authorId: string | undefined, weight: number) => {
      if (!authorId || authorId === userId) return;
      affinity.set(authorId, (affinity.get(authorId) ?? 0) + weight);
    };

    const [likes, replies, reposts, bookmarks] = await Promise.all([
      this.prisma.postLike
        .findMany({
          where: { userId },
          take: 50,
          orderBy: { createdAt: 'desc' },
          select: { post: { select: { authorId: true } } },
        })
        .catch(() => []),
      this.prisma.postReply
        .findMany({
          where: { authorId: userId, deletedAt: null },
          take: 50,
          orderBy: { createdAt: 'desc' },
          select: { post: { select: { authorId: true } } },
        })
        .catch(() => []),
      this.prisma.postRepost
        .findMany({
          where: { userId },
          take: 50,
          orderBy: { createdAt: 'desc' },
          select: { post: { select: { authorId: true } } },
        })
        .catch(() => []),
      this.prisma.bookmark
        .findMany({
          where: { userId },
          take: 50,
          orderBy: { createdAt: 'desc' },
          select: { post: { select: { authorId: true } } },
        })
        .catch(() => []),
    ]);

    for (const row of likes)
      addWeight((row as { post?: { authorId?: string } }).post?.authorId, 1.5);
    for (const row of replies)
      addWeight((row as { post?: { authorId?: string } }).post?.authorId, 2.5);
    for (const row of reposts)
      addWeight((row as { post?: { authorId?: string } }).post?.authorId, 2.5);
    for (const row of bookmarks)
      addWeight((row as { post?: { authorId?: string } }).post?.authorId, 2.0);

    return affinity;
  }

  private seededUnitScore(seed: number, userId: string, postId: string): number {
    const digest = createHash('sha256').update(`${seed}:${userId}:${postId}`).digest();
    const num = digest.readUInt32BE(0);
    return num / 0xffffffff;
  }

  private encodeFeedCursor(seed: number, offset: number): string {
    return `feed_v1:${seed}:${offset}`;
  }

  private decodeFeedCursor(cursor: string | undefined): { seed: number; offset: number } | null {
    if (!cursor || !cursor.startsWith('feed_v1:')) {
      return null;
    }
    const parts = cursor.split(':');
    if (parts.length !== 3) return null;
    const seed = Number(parts[1]);
    const offset = Number(parts[2]);
    if (!Number.isInteger(seed) || !Number.isInteger(offset) || offset < 0) {
      return null;
    }
    return { seed, offset };
  }
}
