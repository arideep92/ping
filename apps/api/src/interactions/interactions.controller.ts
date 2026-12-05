import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiSuccessResponse,
  BookmarksListResult,
  CreateReplyResult,
  DeleteReplyResult,
  GetReplyResult,
  PostBookmarkResult,
  PostLikeResult,
  PostRepliesResult,
  PostRepostResult,
} from '@ping/shared';
import {
  createReplySchema,
  postPaginationQuerySchema,
  type CreateReplyInput,
  type PostPaginationQueryInput,
} from '@ping/validation';
import type { Request } from 'express';
import { AuthGuard, resolveOptionalUserId } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { InteractionsService } from './interactions.service';
import { RepliesService } from './replies.service';

@Controller('posts')
export class PostsInteractionsController {
  constructor(
    @Inject(InteractionsService) private readonly interactionsService: InteractionsService,
    @Inject(RepliesService) private readonly repliesService: RepliesService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Post(':id/like')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'interactions:like', limit: 60, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async likePost(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<PostLikeResult>> {
    const data = await this.interactionsService.likePost(auth.user.id, id);
    return { success: true, data };
  }

  @Delete(':id/like')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async unlikePost(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<PostLikeResult>> {
    const data = await this.interactionsService.unlikePost(auth.user.id, id);
    return { success: true, data };
  }

  @Get(':id/like-status')
  async getLikeStatus(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<PostLikeResult>> {
    const viewerUserId = await resolveOptionalUserId(this.authService, req);
    const data = await this.interactionsService.getLikeStatus(id, viewerUserId);
    return { success: true, data };
  }

  @Post(':id/repost')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'interactions:repost', limit: 60, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async repostPost(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<PostRepostResult>> {
    const data = await this.interactionsService.repostPost(auth.user.id, id);
    return { success: true, data };
  }

  @Delete(':id/repost')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async undoRepost(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<PostRepostResult>> {
    const data = await this.interactionsService.undoRepost(auth.user.id, id);
    return { success: true, data };
  }

  @Get(':id/repost-status')
  async getRepostStatus(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<PostRepostResult>> {
    const viewerUserId = await resolveOptionalUserId(this.authService, req);
    const data = await this.interactionsService.getRepostStatus(id, viewerUserId);
    return { success: true, data };
  }

  @Post(':id/bookmark')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'interactions:bookmark', limit: 60, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async bookmarkPost(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<PostBookmarkResult>> {
    const data = await this.interactionsService.bookmarkPost(auth.user.id, id);
    return { success: true, data };
  }

  @Delete(':id/bookmark')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async removeBookmark(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<PostBookmarkResult>> {
    const data = await this.interactionsService.removeBookmark(auth.user.id, id);
    return { success: true, data };
  }

  @Post(':id/replies')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'interactions:reply', limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.CREATED)
  async createReply(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createReplySchema)) body: CreateReplyInput,
  ): Promise<ApiSuccessResponse<CreateReplyResult>> {
    const data = await this.repliesService.createReply(auth.user.id, id, body);
    return { success: true, data };
  }

  @Get(':id/replies')
  async getPostReplies(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(postPaginationQuerySchema)) query: PostPaginationQueryInput,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<PostRepliesResult>> {
    const viewerUserId = await resolveOptionalUserId(this.authService, req);
    const data = await this.repliesService.getPostReplies(id, query, viewerUserId);
    return { success: true, data };
  }
}

@Controller('replies')
export class RepliesController {
  constructor(
    @Inject(RepliesService) private readonly repliesService: RepliesService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Get(':id')
  async getReply(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<GetReplyResult>> {
    const viewerUserId = await resolveOptionalUserId(this.authService, req);
    const data = await this.repliesService.getReplyById(id, viewerUserId);
    return { success: true, data };
  }

  @Post(':id/replies')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'interactions:reply', limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.CREATED)
  async replyToReply(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createReplySchema)) body: CreateReplyInput,
  ): Promise<ApiSuccessResponse<CreateReplyResult>> {
    const data = await this.repliesService.replyToReply(auth.user.id, id, body);
    return { success: true, data };
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteReply(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<DeleteReplyResult>> {
    const data = await this.repliesService.deleteReply(auth.user.id, id);
    return { success: true, data };
  }
}

@Controller('bookmarks')
export class BookmarksController {
  constructor(
    @Inject(InteractionsService) private readonly interactionsService: InteractionsService,
  ) {}

  @Get()
  @UseGuards(AuthGuard)
  async getBookmarks(
    @CurrentAuth() auth: AuthenticatedContext,
    @Query(new ZodValidationPipe(postPaginationQuerySchema)) query: PostPaginationQueryInput,
  ): Promise<ApiSuccessResponse<BookmarksListResult>> {
    const data = await this.interactionsService.getBookmarks(auth.user.id, query);
    return { success: true, data };
  }
}
