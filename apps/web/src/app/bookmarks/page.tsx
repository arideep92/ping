'use client';

import type { AuthUserDto, BookmarksListResult, PostDto } from '@ping/shared';
import { AlertCircle, Bookmark, Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { PostCard } from '@/components/PostCard';
import { useToast } from '@/components/ToastProvider';
import { interactionsApi, usersApi } from '@/lib/api';

export default function BookmarksPage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [page, setPage] = useState<BookmarksListResult | null>(null);
  const [items, setItems] = useState<PostDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBookmarks = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [meRes, bmRes] = await Promise.all([usersApi.me(), interactionsApi.getBookmarks()]);
      setUser(meRes.user);
      setPage(bmRes);
      setItems(bmRes.items);
    } catch {
      router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadBookmarks();
  }, [loadBookmarks]);

  const handleLoadMore = async () => {
    if (!page?.hasMore || !page.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const next = await interactionsApi.getBookmarks(page.nextCursor);
      setPage(next);
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = next.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load more bookmarks.';
      setErrorMsg(message);
      pushToast({ variant: 'error', title: 'Load failed', description: message });
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <AppShell user={user} onSignedOut={() => router.replace('/login')}>
      {/* Sticky frosted-glass header */}
      <div className="sticky top-14 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3.5 backdrop-blur-md lg:top-0">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Bookmarks
            </h1>
            {user ? (
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                @{user.username} · Private collection
              </p>
            ) : null}
          </div>
          {items.length > 0 ? (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
              {items.length} saved
            </span>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="flex items-start gap-3.5 px-5 py-5">
              <div className="skeleton-shimmer h-11 w-11 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2.5">
                <div className="skeleton-shimmer h-4 w-40 rounded" />
                <div className="skeleton-shimmer h-3.5 w-full rounded" />
                <div className="skeleton-shimmer h-3.5 w-2/3 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <div className="px-6 py-16 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-500">
            <AlertCircle className="h-5 w-5" />
          </div>
          <p className="text-sm text-rose-500">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadBookmarks()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)]">
            <Bookmark className="h-5 w-5" />
          </div>
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            No bookmarks yet
          </p>
          <p className="mx-auto mt-1.5 max-w-xs text-sm text-[var(--text-secondary)]">
            Save pings you want to revisit later. Only you can see your saved collection.
          </p>
          <Link
            href="/home"
            className="mt-5 inline-flex items-center rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            Explore timeline
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {items.map((post) => (
            <div key={post.id} className="animate-fade-up">
              <PostCard
                post={post}
                onDeleted={(deletedId) =>
                  setItems((prev) => prev.filter((item) => item.id !== deletedId))
                }
                onBookmarkRemoved={(removedId) =>
                  setItems((prev) => prev.filter((item) => item.id !== removedId))
                }
              />
            </div>
          ))}
        </div>
      )}

      {page?.hasMore ? (
        <div className="border-t border-[var(--border-subtle)] p-5 text-center">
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
