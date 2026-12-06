import { z } from 'zod';

export const searchQuerySchema = z.object({
  q: z.string().trim().max(120).default(''),
  type: z.enum(['posts', 'users', 'tags']).default('posts'),
  cursor: z.string().trim().min(1).max(256).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const trendingTagsQuerySchema = z.object({
  prefix: z.string().trim().max(50).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
export type TrendingTagsQueryInput = z.infer<typeof trendingTagsQuerySchema>;
