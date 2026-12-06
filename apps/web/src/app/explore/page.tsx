'use client';

import type { AuthUserDto, PostDto, SearchType, SearchUserDto, TrendingTagDto } from '@ping/shared';
import { AlertCircle, Hash, Loader2, RefreshCw, Search, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { FollowButton } from '@/components/FollowButton';
import { PostCard } from '@/components/PostCard';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useToast } from '@/components/ToastProvider';
import { ApiClientError, searchApi, usersApi } from '@/lib/api';

function parseSearchType(raw: string | null, q: string): SearchType {
  if (q.trim().startsWith('#')) return 'tags';
  if (raw === 'users' || raw === 'tags' || raw === 'posts') return raw;
  return 'posts';
}

function ExploreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const urlQ = searchParams.get('q') ?? '';
  const urlType = parseSearchType(searchParams.get('type'), urlQ);

  const [viewer, setViewer] = useState<AuthUserDto | null>(null);
  const [query, setQuery] = useState(urlQ);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQ.trim());
  const [filter, setFilter] = useState<SearchType>(urlType);

  const [posts, setPosts] = useState<PostDto[]>([]);
  const [users, setUsers] = useState<SearchUserDto[]>([]);
  const [trendingTags, setTrendingTags] = useState<TrendingTagDto[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<SearchUserDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    usersApi
      .me()
      .then((res) => setViewer(res.user))
      .catch(() => setViewer(null));
  }, []);

  // Sync URL params -> local state on back/forward or hashtag link navigation
  useEffect(() => {
    setQuery(urlQ);
    setDebouncedQuery(urlQ.trim());
    setFilter(urlType);
  }, [urlQ, urlType]);

  // Debounce query input (300ms) and sync to URL
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = query.trim();
      const nextFilter: SearchType = trimmed.startsWith('#') ? 'tags' : filter;
      setDebouncedQuery(trimmed);
      if (trimmed.startsWith('#') && filter !== 'tags') {
        setFilter('tags');
      }

      const sp = new URLSearchParams();
      if (trimmed) sp.set('q', trimmed);
      if (nextFilter !== 'posts' || trimmed) sp.set('type', nextFilter);
      const target = sp.toString() ? `/explore?${sp.toString()}` : '/explore';
      const current = searchParams.toString() ? `/explore?${searchParams.toString()}` : '/explore';
      if (target !== current) {
        router.replace(target, { scroll: false });
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, filter, router, searchParams]);

  // Load discovery trending tags & suggested people
  useEffect(() => {
    let active = true;
    Promise.all([
      searchApi.getTrendingTags({ limit: 12 }).catch(() => ({ items: [] })),
      searchApi.search({ q: '', type: 'users', limit: 6 }).catch(() => null),
    ]).then(([tagsRes, usersRes]) => {
      if (!active) return;
      setTrendingTags(tagsRes.items);
      if (usersRes) setSuggestedUsers(usersRes.users);
    });
    return () => {
      active = false;
    };
  }, []);

  const executeSearch = useCallback(async (q: string, type: SearchType) => {
    if (!q && type !== 'users') {
      setPosts([]);
      setUsers([]);
      setNextCursor(null);
      setHasMore(false);
      setErrorMsg(null);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await searchApi.search({ q, type, limit: 20 });
      setPosts(res.posts);
      setUsers(res.users);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Search failed.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void executeSearch(debouncedQuery, filter);
  }, [debouncedQuery, filter, executeSearch]);

  const handleLoadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loadingMore || loading) return;
    setLoadingMore(true);
    try {
      const res = await searchApi.search({
        q: debouncedQuery,
        type: filter,
        cursor: nextCursor,
        limit: 20,
      });
      if (filter === 'users') {
        setUsers((prev) => {
          const seen = new Set(prev.map((u) => u.id));
          return [...prev, ...res.users.filter((u) => !seen.has(u.id))];
        });
      } else {
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...res.posts.filter((p) => !seen.has(p.id))];
        });
      }
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (error) {
      pushToast({
        variant: 'error',
        title: 'Load failed',
        description: error instanceof Error ? error.message : 'Unable to load more results.',
      });
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, nextCursor, loadingMore, loading, debouncedQuery, filter, pushToast]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void handleLoadMore();
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, handleLoadMore]);

  const handleFilterChange = (nextType: SearchType) => {
    setFilter(nextType);
    const sp = new URLSearchParams();
    if (query.trim()) sp.set('q', query.trim());
    sp.set('type', nextType);
    router.replace(`/explore?${sp.toString()}`, { scroll: false });
  };

  const showDiscovery = debouncedQuery.length === 0 && filter !== 'users';

  return (
    <AppShell user={viewer} onSignedOut={() => router.replace('/login')}>
      {/* Sticky Search Header */}
      <div className="sticky top-14 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3.5 backdrop-blur-md lg:top-0">
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pings, @people, or #hashtags..."
            aria-label="Search Ping"
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query.length > 0 ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="rounded-full p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex items-center gap-2">
          {(
            [
              { key: 'posts', label: 'Pings', icon: Search },
              { key: 'users', label: 'People', icon: Users },
              { key: 'tags', label: '#Hashtags', icon: Hash },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleFilterChange(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {showDiscovery ? (
        <div className="space-y-6 p-5">
          <section>
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Trending #hashtags
            </h2>
            {trendingTags.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                No hashtags yet. Post with #ping to start a conversation.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {trendingTags.map((item) => (
                  <Link
                    key={item.tag}
                    href={`/explore?q=${encodeURIComponent(`#${item.tag}`)}&type=tags`}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs transition-colors hover:border-[var(--accent)]"
                  >
                    <span className="font-semibold text-sky-600 dark:text-sky-400">
                      #{item.tag}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {item.count}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {suggestedUsers.length > 0 ? (
            <section>
              <h2 className="font-display mb-3 text-sm font-bold text-[var(--text-primary)]">
                Suggested people
              </h2>
              <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {suggestedUsers.map((person) => (
                  <div
                    key={person.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <Link
                      href={`/${encodeURIComponent(person.username)}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <ProfileAvatar
                        fullName={person.fullName}
                        username={person.username}
                        avatarUrl={person.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {person.fullName}
                        </p>
                        <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                          @{person.username}
                        </p>
                      </div>
                    </Link>
                    <FollowButton
                      username={person.username}
                      initialFollowing={person.isFollowing}
                      isSelf={person.isSelf}
                      size="sm"
                    />
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
        </div>
      ) : errorMsg ? (
        <div className="px-6 py-16 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500">
            <AlertCircle className="h-5 w-5" />
          </div>
          <p className="text-sm text-rose-500">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void executeSearch(debouncedQuery, filter)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : filter === 'users' ? (
        users.length === 0 ? (
          <div className="px-6 py-20 text-center">
            <p className="font-display text-base font-bold text-[var(--text-primary)]">
              No people found
            </p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              No verified accounts matched &ldquo;{debouncedQuery}&rdquo;.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {users.map((person) => (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-[var(--bg-elevated)]/40"
              >
                <Link
                  href={`/${encodeURIComponent(person.username)}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <ProfileAvatar
                    fullName={person.fullName}
                    username={person.username}
                    avatarUrl={person.avatarUrl}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {person.fullName}
                    </p>
                    <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                      @{person.username}
                    </p>
                    {person.bio ? (
                      <p className="mt-1 line-clamp-1 text-xs text-[var(--text-secondary)]">
                        {person.bio}
                      </p>
                    ) : null}
                  </div>
                </Link>
                <FollowButton
                  username={person.username}
                  initialFollowing={person.isFollowing}
                  isSelf={person.isSelf}
                  size="sm"
                />
              </div>
            ))}
          </div>
        )
      ) : posts.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            No matching pings
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Nothing matched &ldquo;{debouncedQuery}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {posts.map((post) => (
            <div key={post.id} className="animate-fade-up">
              <PostCard
                post={post}
                onDeleted={(deletedId) =>
                  setPosts((prev) => prev.filter((item) => item.id !== deletedId))
                }
              />
            </div>
          ))}
        </div>
      )}

      {hasMore ? (
        <div ref={sentinelRef} className="border-t border-[var(--border-subtle)] p-5 text-center">
          <button
            type="button"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
          >
            {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loadingMore ? 'Loading...' : 'Load more'}
          </button>
        </div>
      ) : null}
    </AppShell>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}
