import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type {
  ApiSuccessResponse,
  DeleteMediaResult,
  MediaAuthResult,
  ValidatedMediaResult,
} from '@ping/shared';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedContext } from '../auth/auth.types';
import { CurrentAuth } from '../auth/current-auth.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import {
  mediaAuthSchema,
  mediaValidateSchema,
  type MediaAuthInput,
  type MediaValidateInput,
} from './media.schemas';
import { MediaService } from './media.service';

@Controller('media')
export class MediaController {
  constructor(@Inject(MediaService) private readonly mediaService: MediaService) {}

  @Post('auth')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'media:auth', limit: 30, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  getUploadAuth(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(mediaAuthSchema)) body: MediaAuthInput,
  ): ApiSuccessResponse<MediaAuthResult> {
    const data = this.mediaService.getUploadAuth(auth.user.id, body);
    return { success: true, data };
  }

  @Post('validate')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'media:validate', limit: 30, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async validateMedia(
    @CurrentAuth() auth: AuthenticatedContext,
    @Body(new ZodValidationPipe(mediaValidateSchema)) body: MediaValidateInput,
  ): Promise<ApiSuccessResponse<ValidatedMediaResult>> {
    const data = await this.mediaService.validateAndRegisterMedia(auth.user.id, body);
    return { success: true, data };
  }

  @Delete(':fileId')
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ keyPrefix: 'media:delete', limit: 20, windowSeconds: 60 })
  @HttpCode(HttpStatus.OK)
  async deleteMedia(
    @CurrentAuth() auth: AuthenticatedContext,
    @Param('fileId') fileId: string,
  ): Promise<ApiSuccessResponse<DeleteMediaResult>> {
    const data = await this.mediaService.deleteMedia(auth.user.id, fileId);
    return { success: true, data };
  }
}
