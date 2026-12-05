'use client';

import type { AuthUserDto, PostDto, PostFeedResult } from '@ping/shared';
import {
  AlertCircle,
  Loader2,
  LogOut,
  MessageSquarePlus,
  RefreshCw,
  Settings,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PingLogo } from '@/components/PingLogo';
import { PostCard } from '@/components/PostCard';
import { PostComposer } from '@/components/PostComposer';
import { ThemeToggle } from '@/components/ThemeToggle';
import { authApi, postsApi, usersApi } from '@/lib/api';

export default function HomeTimelinePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [feed, setFeed] = useState<PostFeedResult | null>(null);
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [meRes, feedRes] = await Promise.all([usersApi.me(), postsApi.getFeed()]);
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

  const handleRefreshFeed = async () => {
    setErrorMsg(null);
    try {
      const feedRes = await postsApi.getFeed();
      setFeed(feedRes);
      setPosts(feedRes.items);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to refresh timeline.');
    }
  };

  const handleLoadMore = async () => {
    if (!feed?.hasMore || !feed.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const next = await postsApi.getFeed(feed.nextCursor);
      setFeed(next);
      setPosts((prev) => [...prev, ...next.items]);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to load more posts.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLogout = async () => {
    await authApi.logout().catch(() => null);
    router.replace('/login');
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#07080A]">
        <div className="mx-auto max-w-2xl border-x border-slate-200 bg-white dark:border-[#1D2330] dark:bg-[#0B0D12]">
          <div className="h-14 border-b border-slate-200 px-5 dark:border-[#1D2330]" />
          <div className="divide-y divide-slate-200 dark:divide-[#1D2330]">
            {Array.from({ length: 4 }, (_, idx) => (
              <div key={idx} className="flex animate-pulse items-start gap-3.5 px-5 py-5">
                <div className="h-12 w-12 shrink-0 rounded-full bg-slate-200 dark:bg-[#181E2B]" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-40 rounded bg-slate-200 dark:bg-[#181E2B]" />
                  <div className="h-3.5 w-full rounded bg-slate-200 dark:bg-[#141923]" />
                  <div className="h-3.5 w-2/3 rounded bg-slate-200 dark:bg-[#141923]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07080A] dark:text-[#F3F5F8]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-[#1D2330] dark:bg-[#07080A]/85">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <PingLogo size="sm" href="/home" />
            <span className="text-sm font-semibold text-slate-500 dark:text-[#66728A]">Home</span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href={`/${user.username}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1D2330] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:text-[#F3F5F8]"
            >
              <User className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">@{user.username}</span>
            </Link>
            <Link
              href="/settings/profile"
              aria-label="Profile settings"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1D2330] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:text-[#F3F5F8]"
            >
              <Settings className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1D2330] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:text-[#F3F5F8]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto min-h-[calc(100vh-61px)] max-w-2xl border-x border-slate-200 bg-white dark:border-[#1D2330] dark:bg-[#0B0D12]">
        <PostComposer
          user={user}
          onCreated={(newPost) => {
            setPosts((prev) => [newPost, ...prev]);
          }}
        />

        {errorMsg ? (
          <div className="flex items-center justify-between gap-3 border-b border-rose-500/20 bg-rose-500/10 px-5 py-3 text-xs text-rose-600 dark:text-rose-300">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMsg}
            </span>
            <button
              type="button"
              onClick={handleRefreshFeed}
              className="inline-flex items-center gap-1 font-semibold underline"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        ) : null}

        {posts.length === 0 ? (
          <div className="px-6 py-20 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-400 dark:border-[#1D2330] dark:bg-[#11151E] dark:text-[#66728A]">
              <MessageSquarePlus className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-base font-semibold">Your timeline is quiet</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-[#66728A]">
              Share your first post above or follow people on Ping to see their posts here.
            </p>
          </div>
        ) : (
          <div>
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onDeleted={(deletedId) => {
                  setPosts((prev) => prev.filter((item) => item.id !== deletedId));
                }}
              />
            ))}

            {feed?.hasMore ? (
              <div className="p-4 text-center">
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-[#232A3B] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:text-[#F3F5F8]"
                >
                  {loadingMore ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Load more
                </button>
              </div>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
