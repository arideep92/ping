import { Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import type { ApiSuccessResponse, SearchResult, TrendingTagsResult } from '@ping/shared';
import {
  searchQuerySchema,
  trendingTagsQuerySchema,
  type SearchQueryInput,
  type TrendingTagsQueryInput,
} from '@ping/validation';
import type { Request } from 'express';
import { resolveOptionalUserId } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RateLimit, RateLimitGuard } from '../common/rate-limit/rate-limit.guard';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(
    @Inject(SearchService) private readonly searchService: SearchService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Get()
  @UseGuards(RateLimitGuard)
  @RateLimit({ keyPrefix: 'search:query', limit: 60, windowSeconds: 60 })
  async search(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: SearchQueryInput,
    @Req() req: Request,
  ): Promise<ApiSuccessResponse<SearchResult>> {
    const viewerUserId = await resolveOptionalUserId(this.authService, req);
    const data = await this.searchService.search(query, viewerUserId);
    return { success: true, data };
  }

  @Get('trending-tags')
  @UseGuards(RateLimitGuard)
  @RateLimit({ keyPrefix: 'search:trending', limit: 60, windowSeconds: 60 })
  async trendingTags(
    @Query(new ZodValidationPipe(trendingTagsQuerySchema)) query: TrendingTagsQueryInput,
  ): Promise<ApiSuccessResponse<TrendingTagsResult>> {
    const data = await this.searchService.getTrendingTags(query);
    return { success: true, data };
  }
}
