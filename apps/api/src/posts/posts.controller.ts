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
  CreatePostResult,
  DeletePostResult,
  GetPostResult,
  LinkPreviewResult,
  PostFeedResult,
  PresignPostMediaResult,
} from '@ping/shared';
import {
  createPostSchema,
  linkPreviewQuerySchema,
  postPaginationQuerySchema,
  presignPostMediaSchema,
  type CreatePostInput,
  type LinkPreviewQueryInput,
  type PostPaginationQueryInput,
  type PresignPostMediaInput,
} from '@ping/validation';
import type { Request } from 'express';
import { AuthGuard, resolveOptionalUserId } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { LinkPreviewService } from './link-preview.service';
import { PostMediaService } from './post-media.service';
import { PostsService } from './posts.service';

@Controller('posts')
export class PostsController {
  constructor(
    @Inject(PostsService) private readonly postsService: PostsService,
    @Inject(PostMediaService) private readonly postMediaService: PostMediaService,
    @Inject(LinkPreviewService) private readonly linkPreviewService: LinkPreviewService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Post('media/presign')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'posts:media:presign', limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.CREATED)
  async presignMedia(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(presignPostMediaSchema)) body: PresignPostMediaInput,
  ): Promise<ApiSuccessResponse<PresignPostMediaResult>> {
    const data = await this.postMediaService.presignPostMedia(auth.user.id, body);
    return { success: true, data };
  }

  @Get('link-preview')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'posts:link-preview', limit: 30, windowSeconds: 60 })
  async getLinkPreview(
    @Query(new ZodValidationPipe(linkPreviewQuerySchema)) query: LinkPreviewQueryInput,
  ): Promise<ApiSuccessResponse<LinkPreviewResult>> {
    const preview = await this.linkPreviewService.unfurl(query.url);
    return { success: true, data: { preview } };
  }

  @Post()
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'posts:create', limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.CREATED)
  async createPost(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(createPostSchema)) body: CreatePostInput,
  ): Promise<ApiSuccessResponse<CreatePostResult>> {
    const data = await this.postsService.createPost(auth.user.id, body);
    return { success: true, data };
  }

  @Get(':id')
  async getPost(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<GetPostResult>> {
    const viewerUserId = await resolveOptionalUserId(this.authService, req);
    const data = await this.postsService.getPostById(id, viewerUserId);
    return { success: true, data };
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async deletePost(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('id') id: string,
  ): Promise<ApiSuccessResponse<DeletePostResult>> {
    const data = await this.postsService.deletePost(auth.user.id, id);
    return { success: true, data };
  }
}

@Controller('users')
export class UserPostsController {
  constructor(
    @Inject(PostsService) private readonly postsService: PostsService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Get(':username/posts')
  async getUserPosts(
    @Param('username') username: string,
    @Query(new ZodValidationPipe(postPaginationQuerySchema)) query: PostPaginationQueryInput,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<PostFeedResult>> {
    const viewerUserId = await resolveOptionalUserId(this.authService, req);
    const data = await this.postsService.getUserPosts(username, query, viewerUserId);
    return { success: true, data };
  }
}

@Controller('feed')
export class FeedController {
  constructor(@Inject(PostsService) private readonly postsService: PostsService) {}

  @Get()
  @UseGuards(AuthGuard)
  async getHomeFeed(
    @CurrentAuth() auth: AuthenticatedContext,
    @Query(new ZodValidationPipe(postPaginationQuerySchema)) query: PostPaginationQueryInput,
  ): Promise<ApiSuccessResponse<PostFeedResult>> {
    const data = await this.postsService.getHomeFeed(auth.user.id, query);
    return { success: true, data };
  }
}
