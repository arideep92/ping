'use client';

import type { AuthUserDto, PostDto, PostFeedResult } from '@ping/shared';
import { AlertCircle, Loader2, RefreshCw, Sparkles, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { PostCard } from '@/components/PostCard';
import { PostComposer } from '@/components/PostComposer';
import { useToast } from '@/components/ToastProvider';
import { postsApi, usersApi } from '@/lib/api';

type FeedMode = 'discover' | 'following';

export default function HomeTimelinePage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [feed, setFeed] = useState<PostFeedResult | null>(null);
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [mode, setMode] = useState<FeedMode>('discover');
  const [loading, setLoading] = useState(true);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [meRes, feedRes] = await Promise.all([
        usersApi.me(),
        postsApi.getFeed(null, 20, 'discover'),
      ]);
      setUser(meRes.user);
      setFeed(feedRes);
      setPosts(feedRes.items);
    } catch {
      router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleModeChange = async (nextMode: FeedMode) => {
    if (nextMode === mode || switchingMode) return;
    setMode(nextMode);
    setSwitchingMode(true);
    setErrorMsg(null);
    try {
      const feedRes = await postsApi.getFeed(null, 20, nextMode);
      setFeed(feedRes);
      setPosts(feedRes.items);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load timeline.';
      setErrorMsg(message);
      pushToast({ variant: 'error', title: 'Load failed', description: message });
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleRefreshFeed = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const feedRes = await postsApi.getFeed(null, 20, mode);
      setFeed(feedRes);
      setPosts(feedRes.items);
      pushToast({ variant: 'info', title: 'Timeline refreshed' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to refresh timeline.';
      setErrorMsg(message);
      pushToast({ variant: 'error', title: 'Refresh failed', description: message });
    } finally {
      setRefreshing(false);
    }
  };

  const handleLoadMore = useCallback(async () => {
    if (!feed?.hasMore || !feed.nextCursor || loadingMore || switchingMode) return;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const next = await postsApi.getFeed(feed.nextCursor, 20, mode);
      setFeed(next);
      setPosts((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = next.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load more posts.';
      setErrorMsg(message);
      pushToast({ variant: 'error', title: 'Load failed', description: message });
    } finally {
      setLoadingMore(false);
    }
  }, [feed?.hasMore, feed?.nextCursor, loadingMore, switchingMode, mode, pushToast]);

  // Infinite scroll observer
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !feed?.hasMore || loading || switchingMode) return;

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
  }, [feed?.hasMore, loading, switchingMode, handleLoadMore]);

  if (loading || !user) {
    return (
      <AppShell user={null}>
        <div className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3.5 backdrop-blur-md">
          <div className="skeleton-shimmer h-6 w-28 rounded-lg" />
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="flex items-start gap-3.5 px-5 py-5">
              <div className="skeleton-shimmer h-11 w-11 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2.5">
                <div className="skeleton-shimmer h-4 w-44 rounded" />
                <div className="skeleton-shimmer h-3.5 w-full rounded" />
                <div className="skeleton-shimmer h-3.5 w-2/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      user={user}
      onPostCreated={(created) => setPosts((prev) => [created, ...prev])}
      onSignedOut={() => router.replace('/login')}
    >
      {/* Sticky frosted-glass header */}
      <div className="sticky top-14 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3 backdrop-blur-md lg:top-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Home
            </h1>
            <div
              role="tablist"
              aria-label="Timeline filter"
              className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
            >
              {(
                [
                  { id: 'discover', label: 'For You' },
                  { id: 'following', label: 'Following' },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => void handleModeChange(tab.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                      active
                        ? 'bg-[var(--accent)] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleRefreshFeed()}
            disabled={refreshing || switchingMode}
            aria-label="Refresh timeline"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Inline composer */}
      <div className="border-b border-[var(--border-subtle)]">
        <PostComposer
          user={user}
          onCreated={(created) => {
            setPosts((prev) => [created, ...prev]);
          }}
        />
      </div>

      {errorMsg ? (
        <div className="mx-5 my-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-400">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleRefreshFeed()}
            className="text-xs font-semibold underline hover:opacity-80"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* Feed stream */}
      {switchingMode ? (
        <div className="divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="flex items-start gap-3.5 px-5 py-5">
              <div className="skeleton-shimmer h-11 w-11 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2.5">
                <div className="skeleton-shimmer h-4 w-44 rounded" />
                <div className="skeleton-shimmer h-3.5 w-full rounded" />
                <div className="skeleton-shimmer h-3.5 w-2/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)]">
            {mode === 'following' ? (
              <Users className="h-5 w-5" />
            ) : (
              <Sparkles className="h-5 w-5" />
            )}
          </div>
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            {mode === 'following'
              ? 'No posts from people you follow yet'
              : 'Ping is quiet right now'}
          </p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
            {mode === 'following'
              ? 'Follow writers in For You to build your personal stream, or share your first ping above.'
              : 'Be the first to share a ping above. Following people will also personalize your feed.'}
          </p>
          {mode === 'following' ? (
            <button
              type="button"
              onClick={() => void handleModeChange('discover')}
              className="mt-5 inline-flex items-center rounded-full bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Browse For You
            </button>
          ) : null}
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

      {feed?.hasMore ? (
        <div ref={sentinelRef} className="border-t border-[var(--border-subtle)] p-5 text-center">
          <button
            type="button"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
          >
            {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {loadingMore ? 'Loading more...' : 'Load more'}
          </button>
        </div>
      ) : null}
    </AppShell>
  );
}
