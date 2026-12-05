import {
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
  FollowActionResult,
  FollowListResult,
  FollowStatusResult,
} from '@ping/shared';
import { followPaginationQuerySchema, type FollowPaginationQueryInput } from '@ping/validation';
import type { Request } from 'express';
import { AuthGuard, extractSessionToken } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { FollowService } from './follow.service';

@Controller('users')
export class FollowController {
  constructor(
    @Inject(FollowService) private readonly followService: FollowService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Get('me/followers')
  @UseGuards(AuthGuard)
  async getMyFollowers(
    @CurrentAuth() auth: AuthenticatedContext,
    @Query(new ZodValidationPipe(followPaginationQuerySchema)) query: FollowPaginationQueryInput,
  ): Promise<ApiSuccessResponse<FollowListResult>> {
    const data = await this.followService.getMyFollowers(auth.user.id, query);
    return { success: true, data };
  }

  @Get('me/following')
  @UseGuards(AuthGuard)
  async getMyFollowing(
    @CurrentAuth() auth: AuthenticatedContext,
    @Query(new ZodValidationPipe(followPaginationQuerySchema)) query: FollowPaginationQueryInput,
  ): Promise<ApiSuccessResponse<FollowListResult>> {
    const data = await this.followService.getMyFollowing(auth.user.id, query);
    return { success: true, data };
  }

  @Post(':username/follow')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async followUser(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('username') username: string,
  ): Promise<ApiSuccessResponse<FollowActionResult>> {
    const data = await this.followService.followUser(auth.user.id, username);
    return { success: true, data };
  }

  @Delete(':username/follow')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async unfollowUser(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('username') username: string,
  ): Promise<ApiSuccessResponse<FollowActionResult>> {
    const data = await this.followService.unfollowUser(auth.user.id, username);
    return { success: true, data };
  }

  @Get(':username/follow-status')
  async getFollowStatus(
    @Param('username') username: string,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<FollowStatusResult>> {
    const viewerUserId = await this.resolveOptionalUserId(req);
    const data = await this.followService.getFollowStatus(username, viewerUserId);
    return { success: true, data };
  }

  @Get(':username/followers')
  async getFollowers(
    @Param('username') username: string,
    @Query(new ZodValidationPipe(followPaginationQuerySchema)) query: FollowPaginationQueryInput,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<FollowListResult>> {
    const viewerUserId = await this.resolveOptionalUserId(req);
    const data = await this.followService.getFollowers(username, query, viewerUserId);
    return { success: true, data };
  }

  @Get(':username/following')
  async getFollowing(
    @Param('username') username: string,
    @Query(new ZodValidationPipe(followPaginationQuerySchema)) query: FollowPaginationQueryInput,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<FollowListResult>> {
    const viewerUserId = await this.resolveOptionalUserId(req);
    const data = await this.followService.getFollowing(username, query, viewerUserId);
    return { success: true, data };
  }

  private async resolveOptionalUserId(req: Request): Promise<string | undefined> {
    const token = extractSessionToken(req);
    if (!token) {
      return undefined;
    }
    const auth = await this.authService.validateSession(token);
    return auth?.user.id;
  }
}
