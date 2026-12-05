import { Body, Controller, Get, Inject, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import type {
  ApiSuccessResponse,
  MeResult,
  PublicProfileResult,
  UpdateProfileResult,
  UsernameAvailabilityResult,
} from '@ping/shared';
import { updateUserProfileSchema, type UpdateUserProfileInput } from '@ping/validation';
import type { Request } from 'express';
import { AuthGuard, extractSessionToken } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(
    @Inject(UsersService) private readonly usersService: UsersService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Get('me')
  @UseGuards(AuthGuard)
  async getMe(@CurrentAuth() auth: AuthenticatedContext): Promise<ApiSuccessResponse<MeResult>> {
    const data = await this.usersService.getMyProfile(auth.user.id);
    return { success: true, data };
  }

  @Patch('me')
  @UseGuards(AuthGuard)
  async updateMe(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(updateUserProfileSchema)) body: UpdateUserProfileInput,
  ): Promise<ApiSuccessResponse<UpdateProfileResult>> {
    const data = await this.usersService.updateMyProfile(auth.user.id, body);
    return { success: true, data };
  }

  @Get('check-username')
  async checkUsername(
    @Query('username') username = '',
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<UsernameAvailabilityResult>> {
    const viewerUserId = await this.resolveOptionalUserId(req);
    const data = await this.usersService.checkUsernameAvailability(username, viewerUserId);
    return { success: true, data };
  }

  @Get(':username')
  async getPublicProfile(
    @Param('username') username: string,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<PublicProfileResult>> {
    const viewerUserId = await this.resolveOptionalUserId(req);
    const data = await this.usersService.getPublicProfile(username, viewerUserId);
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
