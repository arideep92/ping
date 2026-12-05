'use client';

import type { AuthUserDto, FollowListResult, FollowUserSummaryDto } from '@ping/shared';
import { ArrowLeft, Loader2, Users, UserX } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from './AppShell';
import { FollowButton } from './FollowButton';
import { ProfileAvatar } from './ProfileAvatar';
import { ApiClientError, followApi, usersApi } from '@/lib/api';

interface FollowListViewProps {
  mode: 'followers' | 'following';
}

export function FollowListView({ mode }: FollowListViewProps) {
  const params = useParams<{ username: string }>();
  const rawUsername = decodeURIComponent(params.username ?? '').replace(/^@/, '');

  const [viewer, setViewer] = useState<AuthUserDto | null>(null);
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

    Promise.all([req, usersApi.me().catch(() => null)])
      .then(([res, meRes]) => {
        if (!active) return;
        setData(res);
        setItems(res.items);
        setViewer(meRes?.user ?? null);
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
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = next.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Unable to load more users.');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <AppShell user={viewer} onSignedOut={() => setViewer(null)}>
      {/* Sticky header */}
      <div className="sticky top-14 z-20 flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3 backdrop-blur-md lg:top-0">
        <Link
          href={`/${rawUsername}`}
          aria-label="Back to profile"
          className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <p className="font-display text-sm font-bold leading-tight text-[var(--text-primary)]">
            {data ? data.profile.fullName : `@${rawUsername}`}
          </p>
          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            @{data ? data.profile.username : rawUsername} ·{' '}
            {mode === 'followers' ? 'Followers' : 'Following'}
          </p>
        </div>
      </div>

      {/* Mode tabs */}
      <div className="grid grid-cols-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <Link
          href={`/${rawUsername}/followers`}
          className={`relative py-3 text-center text-xs font-semibold transition-colors ${
            mode === 'followers'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Followers
          {mode === 'followers' ? (
            <span className="absolute inset-x-8 bottom-0 h-0.5 rounded-full bg-[var(--accent)]" />
          ) : null}
        </Link>
        <Link
          href={`/${rawUsername}/following`}
          className={`relative py-3 text-center text-xs font-semibold transition-colors ${
            mode === 'following'
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Following
          {mode === 'following' ? (
            <span className="absolute inset-x-8 bottom-0 h-0.5 rounded-full bg-[var(--accent)]" />
          ) : null}
        </Link>
      </div>

      {loading ? (
        <div className="divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="flex items-center gap-3.5 px-5 py-4">
              <div className="skeleton-shimmer h-11 w-11 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton-shimmer h-4 w-36 rounded" />
                <div className="skeleton-shimmer h-3 w-24 rounded" />
              </div>
              <div className="skeleton-shimmer h-8 w-20 rounded-full" />
            </div>
          ))}
        </div>
      ) : notFound ? (
        <div className="px-6 py-20 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
            <UserX className="h-5 w-5" />
          </div>
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            Account not found
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            No user with <span className="font-mono">@{rawUsername}</span> exists.
          </p>
        </div>
      ) : errorMsg ? (
        <div className="px-6 py-20 text-center text-sm text-rose-500">{errorMsg}</div>
      ) : items.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
            <Users className="h-5 w-5" />
          </div>
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            {mode === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {mode === 'followers'
              ? 'When accounts follow this profile, they will appear here.'
              : 'Accounts followed by this profile will appear here.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {items.map((person) => (
            <div
              key={person.id}
              className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--bg-surface)]"
            >
              <Link href={`/${person.username}`} className="flex min-w-0 flex-1 items-start gap-3">
                <ProfileAvatar
                  avatarUrl={person.avatarUrl}
                  fullName={person.fullName}
                  username={person.username}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)] hover:underline">
                    {person.fullName}
                  </p>
                  <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                    @{person.username}
                  </p>
                  {person.bio ? (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {person.bio}
                    </p>
                  ) : null}
                </div>
              </Link>

              {!person.isSelf ? (
                <FollowButton
                  username={person.username}
                  initialFollowing={person.isFollowing}
                  onUpdated={(res) => {
                    setItems((prev) =>
                      prev.map((item) =>
                        item.id === person.id ? { ...item, isFollowing: res.following } : item,
                      ),
                    );
                  }}
                />
              ) : null}
            </div>
          ))}
        </div>
      )}

      {data?.hasMore ? (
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
