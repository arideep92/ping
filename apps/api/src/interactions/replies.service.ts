import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  ApiErrorCode,
  type CreateReplyResult,
  type DeleteReplyResult,
  type GetReplyResult,
  type PostRepliesResult,
  type PostReplyDto,
} from '@ping/shared';
import type { CreateReplyInput, PostPaginationQueryInput } from '@ping/validation';
import { AppException } from '../common/errors/app-exception';
import { InteractionEventsService } from '../notifications/interaction-events.service';
import { PrismaService } from '../prisma/prisma.service';

const REPLY_SELECT = {
  id: true,
  postId: true,
  parentReplyId: true,
  authorId: true,
  content: true,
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
} as const;

type SelectedReply = {
  id: string;
  postId: string;
  parentReplyId: string | null;
  authorId: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
  author: {
    id: string;
    fullName: string;
    username: string;
    avatarUrl: string | null;
  };
};

@Injectable()
export class RepliesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(InteractionEventsService)
    private readonly interactionEvents: InteractionEventsService,
  ) {}

  private async hydrateReplies(
    replies: SelectedReply[],
    viewerUserId?: string,
  ): Promise<PostReplyDto[]> {
    if (replies.length === 0) {
      return [];
    }

    const replyIds = replies.map((r) => r.id);
    const childRows = await this.prisma.postReply.findMany({
      where: {
        parentReplyId: { in: replyIds },
        deletedAt: null,
      },
      select: { parentReplyId: true },
    });

    const childCountMap = new Map<string, number>();
    for (const row of childRows) {
      if (row.parentReplyId) {
        childCountMap.set(row.parentReplyId, (childCountMap.get(row.parentReplyId) ?? 0) + 1);
      }
    }

    return replies.map((reply) => ({
      id: reply.id,
      postId: reply.postId,
      parentReplyId: reply.parentReplyId,
      authorId: reply.authorId,
      content: reply.content,
      author: {
        id: reply.author.id,
        fullName: reply.author.fullName,
        username: reply.author.username,
        avatarUrl: reply.author.avatarUrl,
      },
      isOwner: viewerUserId !== undefined && viewerUserId === reply.authorId,
      repliesCount: childCountMap.get(reply.id) ?? 0,
      createdAt: reply.createdAt.toISOString(),
      updatedAt: reply.updatedAt.toISOString(),
    }));
  }

  async createReply(
    authorId: string,
    postId: string,
    input: CreateReplyInput,
  ): Promise<CreateReplyResult> {
    const post = await this.prisma.post.findFirst({
      where: {
        id: postId,
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      select: { id: true, authorId: true },
    });

    if (!post) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Post not found',
      });
    }

    const { reply, postRepliesCount } = await this.prisma.$transaction(async (tx) => {
      const created = await tx.postReply.create({
        data: {
          authorId,
          postId,
          parentReplyId: null,
          content: input.content,
        },
        select: REPLY_SELECT,
      });

      const updatedPost = await tx.post.update({
        where: { id: postId },
        data: { repliesCount: { increment: 1 } },
        select: { repliesCount: true },
      });

      return { reply: created, postRepliesCount: updatedPost.repliesCount };
    });

    await this.interactionEvents.emitInteraction({
      type: 'POST_REPLIED',
      actorId: authorId,
      recipientId: post.authorId,
      postId,
      replyId: reply.id,
      createdAt: new Date().toISOString(),
    });

    const [hydrated] = await this.hydrateReplies([reply as SelectedReply], authorId);
    return {
      reply: hydrated!,
      postRepliesCount,
    };
  }

  async getPostReplies(
    postId: string,
    query: PostPaginationQueryInput,
    viewerUserId?: string,
  ): Promise<PostRepliesResult> {
    const post = await this.prisma.post.findFirst({
      where: {
        id: postId,
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      select: { id: true },
    });

    if (!post) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Post not found',
      });
    }

    const rows = await this.prisma.postReply.findMany({
      where: {
        postId,
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: REPLY_SELECT,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = (hasMore ? rows.slice(0, query.limit) : rows) as SelectedReply[];
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;

    const items = await this.hydrateReplies(pageRows, viewerUserId);

    return {
      items,
      nextCursor,
      hasMore,
    };
  }

  async getReplyById(replyId: string, viewerUserId?: string): Promise<GetReplyResult> {
    const reply = await this.prisma.postReply.findFirst({
      where: {
        id: replyId,
        deletedAt: null,
        post: { deletedAt: null },
        author: { isEmailVerified: true },
      },
      select: REPLY_SELECT,
    });

    if (!reply) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Reply not found',
      });
    }

    const [hydrated] = await this.hydrateReplies([reply as SelectedReply], viewerUserId);
    return { reply: hydrated! };
  }

  async replyToReply(
    authorId: string,
    parentReplyId: string,
    input: CreateReplyInput,
  ): Promise<CreateReplyResult> {
    const parentReply = await this.prisma.postReply.findFirst({
      where: {
        id: parentReplyId,
        deletedAt: null,
        post: { deletedAt: null, author: { isEmailVerified: true } },
        author: { isEmailVerified: true },
      },
      select: {
        id: true,
        postId: true,
        authorId: true,
        post: {
          select: { authorId: true },
        },
      },
    });

    if (!parentReply) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Parent reply not found',
      });
    }

    const { reply, postRepliesCount } = await this.prisma.$transaction(async (tx) => {
      const created = await tx.postReply.create({
        data: {
          authorId,
          postId: parentReply.postId,
          parentReplyId: parentReply.id,
          content: input.content,
        },
        select: REPLY_SELECT,
      });

      const updatedPost = await tx.post.update({
        where: { id: parentReply.postId },
        data: { repliesCount: { increment: 1 } },
        select: { repliesCount: true },
      });

      return { reply: created, postRepliesCount: updatedPost.repliesCount };
    });

    const nowIso = new Date().toISOString();
    await this.interactionEvents.emitInteraction({
      type: 'REPLY_REPLIED',
      actorId: authorId,
      recipientId: parentReply.authorId,
      postId: parentReply.postId,
      replyId: reply.id,
      createdAt: nowIso,
    });

    if (parentReply.post.authorId !== parentReply.authorId) {
      await this.interactionEvents.emitInteraction({
        type: 'POST_REPLIED',
        actorId: authorId,
        recipientId: parentReply.post.authorId,
        postId: parentReply.postId,
        replyId: reply.id,
        createdAt: nowIso,
      });
    }

    const [hydrated] = await this.hydrateReplies([reply as SelectedReply], authorId);
    return {
      reply: hydrated!,
      postRepliesCount,
    };
  }

  async deleteReply(userId: string, replyId: string): Promise<DeleteReplyResult> {
    const existing = await this.prisma.postReply.findFirst({
      where: {
        id: replyId,
        deletedAt: null,
      },
      select: {
        id: true,
        authorId: true,
        postId: true,
      },
    });

    if (!existing) {
      throw new AppException({
        code: ApiErrorCode.NOT_FOUND,
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Reply not found',
      });
    }

    if (existing.authorId !== userId) {
      throw new AppException({
        code: ApiErrorCode.FORBIDDEN,
        statusCode: HttpStatus.FORBIDDEN,
        message: 'You can only delete your own replies',
      });
    }

    const postRepliesCount = await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.postReply.updateMany({
        where: {
          id: replyId,
          authorId: userId,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      if (deleted.count === 1) {
        await tx.post.updateMany({
          where: { id: existing.postId, repliesCount: { gt: 0 } },
          data: { repliesCount: { decrement: 1 } },
        });
      }

      const post = await tx.post.findUnique({
        where: { id: existing.postId },
        select: { repliesCount: true },
      });
      return post?.repliesCount ?? 0;
    });

    return {
      deleted: true,
      id: replyId,
      postId: existing.postId,
      postRepliesCount,
    };
  }
}
