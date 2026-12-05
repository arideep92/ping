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
  PostFeedResult,
  PostRepliesResult,
} from '@ping/shared';
import {
  createPostSchema,
  postPaginationQuerySchema,
  type CreatePostInput,
  type PostPaginationQueryInput,
} from '@ping/validation';
import type { Request } from 'express';
import { AuthGuard, extractSessionToken } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PostsService } from './posts.service';

@Controller('posts')
export class PostsController {
  constructor(
    @Inject(PostsService) private readonly postsService: PostsService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Post()
  @UseGuards(AuthGuard)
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
    const viewerUserId = await this.resolveOptionalUserId(req);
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

  @Get(':id/replies')
  async getReplies(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(postPaginationQuerySchema)) query: PostPaginationQueryInput,
  ): Promise<ApiSuccessResponse<PostRepliesResult>> {
    const data = await this.postsService.getPostReplies(id, query);
    return { success: true, data };
  }

  private async resolveOptionalUserId(req: Request): Promise<string | undefined> {
    const token = extractSessionToken(req);
    if (!token) return undefined;
    const auth = await this.authService.validateSession(token);
    return auth?.user.id;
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
    const token = extractSessionToken(req);
    const auth = token ? await this.authService.validateSession(token) : null;
    const data = await this.postsService.getUserPosts(username, query, auth?.user.id);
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
