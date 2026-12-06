import { Inject, Injectable } from '@nestjs/common';
import {
  type SearchResult,
  type SearchType,
  type SearchUserDto,
  type TrendingTagsResult,
  extractHashtags,
  normalizeHashtag,
  normalizeMention,
} from '@ping/shared';
import type { SearchQueryInput, TrendingTagsQueryInput } from '@ping/validation';
import { POST_SELECT, PostsService, type SelectedPost } from '../posts/posts.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SearchService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PostsService) private readonly postsService: PostsService,
  ) {}

  async search(query: SearchQueryInput, viewerUserId?: string): Promise<SearchResult> {
    const rawQuery = query.q.trim();
    const effectiveType: SearchType = rawQuery.startsWith('#') ? 'tags' : query.type;

    if (effectiveType === 'tags') {
      return this.searchByTag(rawQuery, query.cursor, query.limit, viewerUserId);
    }

    if (effectiveType === 'users') {
      return this.searchUsers(rawQuery, query.cursor, query.limit, viewerUserId);
    }

    return this.searchPosts(rawQuery, query.cursor, query.limit, viewerUserId);
  }

  async getTrendingTags(query: TrendingTagsQueryInput): Promise<TrendingTagsResult> {
    const normalizedPrefix = query.prefix ? normalizeHashtag(query.prefix) : '';

    const recentPosts = await this.prisma.post.findMany({
      where: {
        deletedAt: null,
        author: { isEmailVerified: true },
      },
      take: 250,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { content: true },
    });

    const counts = new Map<string, number>();
    for (const post of recentPosts) {
      const tags = extractHashtags(post.content);
      for (const tag of tags) {
        if (normalizedPrefix && !tag.startsWith(normalizedPrefix)) {
          continue;
        }
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }

    const items = Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.tag.localeCompare(b.tag)))
      .slice(0, query.limit);

    return { items };
  }

  private async searchByTag(
    rawQuery: string,
    cursor: string | undefined,
    limit: number,
    viewerUserId?: string,
  ): Promise<SearchResult> {
    const tag = normalizeHashtag(rawQuery);
    if (!tag) {
      return {
        type: 'tags',
        query: rawQuery,
        posts: [],
        users: [],
        nextCursor: null,
        hasMore: false,
      };
    }

    const rows = await this.prisma.post.findMany({
      where: {
        deletedAt: null,
        author: { isEmailVerified: true },
        content: { contains: `#${tag}`, mode: 'insensitive' },
      },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: POST_SELECT,
    });

    const hasMore = rows.length > limit;
    const pageRows = (hasMore ? rows.slice(0, limit) : rows) as unknown as SelectedPost[];
    const exactRows = pageRows.filter((row) => extractHashtags(row.content).includes(tag));
    const lastRow = pageRows[pageRows.length - 1];
    const posts = await this.postsService.hydratePosts(exactRows, viewerUserId);

    return {
      type: 'tags',
      query: rawQuery,
      posts,
      users: [],
      nextCursor: hasMore && lastRow ? lastRow.id : null,
      hasMore,
    };
  }

  private async searchPosts(
    rawQuery: string,
    cursor: string | undefined,
    limit: number,
    viewerUserId?: string,
  ): Promise<SearchResult> {
    if (!rawQuery) {
      return {
        type: 'posts',
        query: rawQuery,
        posts: [],
        users: [],
        nextCursor: null,
        hasMore: false,
      };
    }

    const handleNeedle = rawQuery.startsWith('@') ? normalizeMention(rawQuery) : rawQuery;

    const rows = await this.prisma.post.findMany({
      where: {
        deletedAt: null,
        author: { isEmailVerified: true },
        OR: [
          { content: { contains: rawQuery, mode: 'insensitive' } },
          ...(handleNeedle
            ? [{ author: { username: { contains: handleNeedle, mode: 'insensitive' as const } } }]
            : []),
          { author: { fullName: { contains: rawQuery, mode: 'insensitive' } } },
        ],
      },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: POST_SELECT,
    });

    const hasMore = rows.length > limit;
    const pageRows = (hasMore ? rows.slice(0, limit) : rows) as unknown as SelectedPost[];
    const lastRow = pageRows[pageRows.length - 1];
    const posts = await this.postsService.hydratePosts(pageRows, viewerUserId);

    return {
      type: 'posts',
      query: rawQuery,
      posts,
      users: [],
      nextCursor: hasMore && lastRow ? lastRow.id : null,
      hasMore,
    };
  }

  private async searchUsers(
    rawQuery: string,
    cursor: string | undefined,
    limit: number,
    viewerUserId?: string,
  ): Promise<SearchResult> {
    const needle = rawQuery.startsWith('@') ? normalizeMention(rawQuery) : rawQuery;

    const rows = await this.prisma.user.findMany({
      where: {
        isEmailVerified: true,
        ...(needle
          ? {
              OR: [
                { username: { contains: needle, mode: 'insensitive' } },
                { fullName: { contains: needle, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ followersCount: 'desc' }, { id: 'asc' }],
      select: {
        id: true,
        fullName: true,
        username: true,
        bio: true,
        avatarUrl: true,
        isEmailVerified: true,
        followersCount: true,
        followingCount: true,
        postsCount: true,
      },
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];

    let followingSet = new Set<string>();
    if (viewerUserId && pageRows.length > 0) {
      const follows = await this.prisma.follow.findMany({
        where: {
          followerId: viewerUserId,
          followingId: { in: pageRows.map((u) => u.id) },
        },
        select: { followingId: true },
      });
      followingSet = new Set(follows.map((f) => f.followingId));
    }

    const users: SearchUserDto[] = pageRows.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      username: u.username,
      bio: u.bio,
      avatarUrl: u.avatarUrl,
      isEmailVerified: u.isEmailVerified,
      followersCount: u.followersCount,
      followingCount: u.followingCount,
      postsCount: u.postsCount,
      isFollowing: followingSet.has(u.id),
      isSelf: viewerUserId === u.id,
    }));

    return {
      type: 'users',
      query: rawQuery,
      posts: [],
      users,
      nextCursor: hasMore && lastRow ? lastRow.id : null,
      hasMore,
    };
  }
}
