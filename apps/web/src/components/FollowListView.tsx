'use client';

import type { FollowListResult, FollowUserSummaryDto } from '@ping/shared';
import { ArrowLeft, Loader2, Users, UserX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { FollowButton } from './FollowButton';
import { PingLogo } from './PingLogo';
import { ProfileAvatar } from './ProfileAvatar';
import { ThemeToggle } from './ThemeToggle';
import { ApiClientError, followApi } from '@/lib/api';

interface FollowListViewProps {
  mode: 'followers' | 'following';
}

export function FollowListView({ mode }: FollowListViewProps) {
  const params = useParams<{ username: string }>();
  const rawUsername = decodeURIComponent(params.username ?? '').replace(/^@/, '');

  const [data, setData] = useState<FollowListResult | null>(null);
  const [items, setItems] = useState<FollowUserSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);

    const req =
      mode === 'followers'
        ? followApi.getFollowers(rawUsername)
        : followApi.getFollowing(rawUsername);

    req
      .then((res) => {
        if (!active) return;
        setData(res);
        setItems(res.items);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiClientError && error.status === 404) {
          setNotFound(true);
        } else {
          setErrorMsg(error instanceof Error ? error.message : 'Unable to load list.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [rawUsername, mode]);

  const handleLoadMore = async () => {
    if (!data?.hasMore || !data.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const next =
        mode === 'followers'
          ? await followApi.getFollowers(rawUsername, data.nextCursor)
          : await followApi.getFollowing(rawUsername, data.nextCursor);
      setData(next);
      setItems((prev) => [...prev, ...next.items]);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to load more users.');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07080A] dark:text-[#F3F5F8]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-[#1D2330] dark:bg-[#07080A]/85">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/${rawUsername}`}
              aria-label="Back to profile"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94A0B8] dark:hover:bg-[#12161F] dark:hover:text-[#F3F5F8]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            {data ? (
              <div>
                <p className="text-sm font-semibold leading-tight">{data.profile.fullName}</p>
                <p className="font-mono text-xs text-slate-500 dark:text-[#66728A]">
                  @{data.profile.username}
                </p>
              </div>
            ) : (
              <PingLogo size="sm" href="/" />
            )}
          </div>
          <ThemeToggle />
        </div>

        {!notFound ? (
          <div className="mx-auto grid max-w-2xl grid-cols-2 border-t border-slate-200 dark:border-[#1D2330]">
            <Link
              href={`/${rawUsername}/followers`}
              className={`relative py-3 text-center text-sm font-medium transition-colors ${
                mode === 'followers'
                  ? 'text-slate-900 dark:text-[#F3F5F8]'
                  : 'text-slate-500 hover:bg-slate-50 dark:text-[#66728A] dark:hover:bg-[#11151E]'
              }`}
            >
              Followers{data ? ` (${data.profile.followersCount})` : ''}
              {mode === 'followers' ? (
                <span className="absolute inset-x-1/4 bottom-0 h-0.5 rounded-full bg-[#1D9BF0]" />
              ) : null}
            </Link>
            <Link
              href={`/${rawUsername}/following`}
              className={`relative py-3 text-center text-sm font-medium transition-colors ${
                mode === 'following'
                  ? 'text-slate-900 dark:text-[#F3F5F8]'
                  : 'text-slate-500 hover:bg-slate-50 dark:text-[#66728A] dark:hover:bg-[#11151E]'
              }`}
            >
              Following{data ? ` (${data.profile.followingCount})` : ''}
              {mode === 'following' ? (
                <span className="absolute inset-x-1/4 bottom-0 h-0.5 rounded-full bg-[#1D9BF0]" />
              ) : null}
            </Link>
          </div>
        ) : null}
      </header>

      <main className="mx-auto min-h-[calc(100vh-105px)] max-w-2xl border-x border-slate-200 bg-white dark:border-[#1D2330] dark:bg-[#0B0D12]">
        {loading ? (
          <div className="divide-y divide-slate-200 dark:divide-[#1D2330]">
            {Array.from({ length: 4 }, (_, idx) => (
              <div key={idx} className="flex animate-pulse items-start gap-3.5 px-5 py-4">
                <div className="h-12 w-12 shrink-0 rounded-full bg-slate-200 dark:bg-[#181E2B]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-36 rounded bg-slate-200 dark:bg-[#181E2B]" />
                  <div className="h-3 w-24 rounded bg-slate-200 dark:bg-[#141923]" />
                  <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-[#141923]" />
                </div>
              </div>
            ))}
          </div>
        ) : notFound ? (
          <div className="px-6 py-20 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-500 dark:border-[#1D2330] dark:bg-[#11151E] dark:text-[#94A0B8]">
              <UserX className="h-5 w-5" />
            </div>
            <h1 className="mt-4 text-xl font-semibold">This account doesn&apos;t exist</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-[#94A0B8]">
              No profile was found for <span className="font-mono">@{rawUsername}</span>.
            </p>
          </div>
        ) : (
          <div>
            {errorMsg ? (
              <div className="border-b border-rose-500/20 bg-rose-500/10 px-5 py-3 text-xs text-rose-500 dark:text-rose-400">
                {errorMsg}
              </div>
            ) : null}

            {items.length === 0 ? (
              <div className="px-6 py-20 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-400 dark:border-[#1D2330] dark:bg-[#11151E] dark:text-[#66728A]">
                  <Users className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-semibold">
                  {mode === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-[#66728A]">
                  {mode === 'followers'
                    ? `When people follow @${rawUsername}, they will appear here.`
                    : `Accounts @${rawUsername} follows will appear here.`}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-[#1D2330]">
                {items.map((person) => (
                  <li
                    key={person.id}
                    className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-[#10131B]"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <Link href={`/${person.username}`} className="shrink-0">
                        <ProfileAvatar
                          fullName={person.fullName}
                          username={person.username}
                          avatarUrl={person.avatarUrl}
                          size="md"
                          className="border-2"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/${person.username}`}
                          className="block truncate text-sm font-semibold text-slate-900 hover:underline dark:text-[#F3F5F8]"
                        >
                          {person.fullName}
                        </Link>
                        <Link
                          href={`/${person.username}`}
                          className="block truncate font-mono text-xs text-slate-500 dark:text-[#66728A]"
                        >
                          @{person.username}
                        </Link>
                        {person.bio ? (
                          <p className="mt-1.5 line-clamp-2 text-sm text-slate-700 dark:text-[#C5CDDD]">
                            {person.bio}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="shrink-0 pt-0.5">
                      <FollowButton
                        username={person.username}
                        initialFollowing={person.isFollowing}
                        isSelf={person.isSelf}
                        size="sm"
                        onError={(msg) => setErrorMsg(msg)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {data?.hasMore ? (
              <div className="border-t border-slate-200 p-4 text-center dark:border-[#1D2330]">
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
