'use client';

import type {
  AuthUserDto,
  PostDto,
  PostFeedResult,
  PublicUserProfileDto,
  UserRepliesResult,
  UserReplyItemDto,
} from '@ping/shared';
import {
  ArrowLeft,
  Calendar,
  CornerDownRight,
  FileText,
  Loader2,
  MessageCircle,
  Pencil,
  Settings,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { EditProfileModal } from '@/components/EditProfileModal';
import { FollowButton } from '@/components/FollowButton';
import { PostCard } from '@/components/PostCard';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useToast } from '@/components/ToastProvider';
import { ApiClientError, postsApi, usersApi } from '@/lib/api';
import { formatJoinedDate, formatRelativeTime } from '@/lib/date';
import { getOptimizedImageUrl } from '@/lib/imagekit';

type TabKey = 'posts' | 'replies' | 'media';

function hashUsername(username: string): number {
  let hash = 2166136261;
  for (let i = 0; i < username.length; i += 1) {
    hash ^= username.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function DeterministicCover({ username }: { username: string }) {
  const { angle, shiftX, shiftY, ringSize } = useMemo(() => {
    const h = hashUsername(username || 'ping');
    return {
      angle: 110 + (h % 60),
      shiftX: 15 + ((h >> 4) % 70),
      shiftY: 20 + ((h >> 8) % 60),
      ringSize: 160 + ((h >> 12) % 120),
    };
  }, [username]);

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{
        background: `linear-gradient(${angle}deg, var(--bg-surface) 0%, var(--bg-elevated) 55%, var(--accent-soft) 100%)`,
      }}
    >
      <svg
        className="h-full w-full opacity-35"
        viewBox="0 0 640 200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${username}`} width="32" height="32" patternUnits="userSpaceOnUse">
            <path
              d="M 32 0 L 0 0 0 32"
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="0.75"
            />
          </pattern>
        </defs>
        <rect width="640" height="200" fill={`url(#grid-${username})`} />
        <circle
          cx={`${shiftX}%`}
          cy={`${shiftY}%`}
          r={ringSize / 2}
          fill="none"
          stroke="var(--accent)"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <circle
          cx={`${shiftX}%`}
          cy={`${shiftY}%`}
          r={ringSize / 3}
          fill="var(--accent)"
          fillOpacity="0.08"
        />
      </svg>
    </div>
  );
}

export default function PublicProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const { pushToast } = useToast();
  const rawUsername = decodeURIComponent(params.username ?? '').replace(/^@/, '');

  const [profile, setProfile] = useState<PublicUserProfileDto | null>(null);
  const [viewer, setViewer] = useState<AuthUserDto | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followError, setFollowError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [coverError, setCoverError] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('posts');
  const [editOpen, setEditOpen] = useState(false);
  const [postsFeed, setPostsFeed] = useState<PostFeedResult | null>(null);
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [repliesFeed, setRepliesFeed] = useState<UserRepliesResult | null>(null);
  const [replies, setReplies] = useState<UserReplyItemDto[]>([]);
  const [loadingMoreReplies, setLoadingMoreReplies] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);
    setCoverError(false);

    Promise.all([
      usersApi.getPublicProfile(rawUsername),
      postsApi.getUserPosts(rawUsername).catch(() => null),
      postsApi.getUserReplies(rawUsername).catch(() => null),
      usersApi.me().catch(() => null),
    ])
      .then(([profileRes, postsRes, repliesRes, meRes]) => {
        if (!active) return;
        setProfile(profileRes.profile);
        setIsOwner(profileRes.isOwner);
        setIsFollowing(profileRes.isFollowing);
        setFollowError(null);
        setPostsFeed(postsRes);
        setPosts(postsRes?.items ?? []);
        setRepliesFeed(repliesRes);
        setReplies(repliesRes?.items ?? []);
        setViewer(meRes?.user ?? null);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiClientError && error.status === 404) {
          setNotFound(true);
        } else {
          setErrorMsg(error instanceof Error ? error.message : 'Unable to load profile.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [rawUsername]);

  const handleSaved = (updated: AuthUserDto) => {
    setViewer(updated);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            fullName: updated.fullName,
            username: updated.username,
            bio: updated.bio,
            avatarUrl: updated.avatarUrl,
            coverImageUrl: updated.coverImageUrl,
            updatedAt: updated.updatedAt,
          }
        : prev,
    );
    setCoverError(false);
    setEditOpen(false);
    pushToast({ variant: 'success', title: 'Profile updated' });
    if (updated.username !== rawUsername.toLowerCase()) {
      router.replace(`/${updated.username}`);
    }
  };

  const handleLoadMorePosts = async () => {
    if (!postsFeed?.hasMore || !postsFeed.nextCursor || loadingMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const next = await postsApi.getUserPosts(rawUsername, postsFeed.nextCursor);
      setPostsFeed(next);
      setPosts((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = next.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } finally {
      setLoadingMorePosts(false);
    }
  };

  const handleLoadMoreReplies = async () => {
    if (!repliesFeed?.hasMore || !repliesFeed.nextCursor || loadingMoreReplies) return;
    setLoadingMoreReplies(true);
    try {
      const next = await postsApi.getUserReplies(rawUsername, repliesFeed.nextCursor);
      setRepliesFeed(next);
      setReplies((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = next.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } finally {
      setLoadingMoreReplies(false);
    }
  };

  const displayedPosts =
    activeTab === 'media'
      ? posts.filter((p) => p.attachments.length > 0 || p.media.length > 0)
      : posts;

  return (
    <AppShell
      user={viewer}
      onPostCreated={(created) => {
        if (isOwner) {
          setPosts((prev) => [created, ...prev]);
          setProfile((prev) => (prev ? { ...prev, postsCount: prev.postsCount + 1 } : prev));
        }
      }}
      onSignedOut={() => {
        setViewer(null);
        setIsOwner(false);
      }}
    >
      {/* Sticky header */}
      <div className="sticky top-14 z-20 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3 backdrop-blur-md lg:top-0">
        <div className="flex items-center gap-3">
          <Link
            href={viewer ? '/home' : '/'}
            aria-label="Back"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          {profile ? (
            <div>
              <p className="font-display text-sm font-bold leading-tight text-[var(--text-primary)]">
                {profile.fullName}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {profile.postsCount} {profile.postsCount === 1 ? 'ping' : 'pings'}
              </p>
            </div>
          ) : (
            <p className="font-display text-sm font-bold text-[var(--text-primary)]">Profile</p>
          )}
        </div>

        {isOwner ? (
          <Link
            href="/settings/profile"
            aria-label="Profile settings"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Settings</span>
          </Link>
        ) : null}
      </div>

      {loading ? (
        <div>
          <div className="skeleton-shimmer h-44 w-full" />
          <div className="px-5 pb-6">
            <div className="-mt-12 mb-4 flex items-end justify-between">
              <div className="skeleton-shimmer h-24 w-24 rounded-full border-4 border-[var(--bg-canvas)]" />
              <div className="skeleton-shimmer h-9 w-28 rounded-full" />
            </div>
            <div className="skeleton-shimmer h-6 w-48 rounded" />
            <div className="skeleton-shimmer mt-2 h-4 w-32 rounded" />
            <div className="skeleton-shimmer mt-4 h-4 w-full rounded" />
            <div className="skeleton-shimmer mt-2 h-4 w-2/3 rounded" />
          </div>
        </div>
      ) : notFound ? (
        <div className="px-6 py-24 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
            <UserX className="h-5 w-5" />
          </div>
          <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Account not found
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            No user with <span className="font-mono">@{rawUsername}</span> exists on Ping.
          </p>
          <Link
            href={viewer ? '/home' : '/'}
            className="mt-6 inline-flex items-center rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            Return home
          </Link>
        </div>
      ) : errorMsg || !profile ? (
        <div className="px-6 py-24 text-center">
          <p className="text-sm text-rose-500">{errorMsg ?? 'Unable to load profile.'}</p>
        </div>
      ) : (
        <>
          {/* Banner */}
          <div className="relative h-44 w-full overflow-hidden border-b border-[var(--border-subtle)]">
            {profile.coverImageUrl && !coverError ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={getOptimizedImageUrl(profile.coverImageUrl, { width: 1200, quality: 82 })}
                alt={`${profile.fullName}'s cover banner`}
                loading="lazy"
                onError={() => setCoverError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <DeterministicCover username={profile.username} />
            )}
          </div>

          {/* Identity block */}
          <div className="px-5 pb-5">
            <div className="-mt-12 mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="rounded-full ring-4 ring-[var(--bg-canvas)]">
                <ProfileAvatar
                  avatarUrl={profile.avatarUrl}
                  fullName={profile.fullName}
                  username={profile.username}
                  size="xl"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit profile
                  </button>
                ) : (
                  <FollowButton
                    username={profile.username}
                    initialFollowing={isFollowing}
                    onUpdated={(next) => {
                      setIsFollowing(next.following);
                      setFollowError(null);
                      setProfile((prev) =>
                        prev
                          ? {
                              ...prev,
                              followersCount: next.followersCount,
                              followingCount: next.followingCount,
                            }
                          : prev,
                      );
                    }}
                    onError={(msg) => setFollowError(msg)}
                  />
                )}
              </div>
            </div>

            {followError ? (
              <p className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {followError}
              </p>
            ) : null}

            <h1 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)]">
              {profile.fullName}
            </h1>
            <p className="font-mono text-xs text-[var(--text-muted)]">@{profile.username}</p>

            {profile.bio ? (
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--text-primary)]">
                {profile.bio}
              </p>
            ) : isOwner ? (
              <p className="mt-3 text-sm italic text-[var(--text-muted)]">
                Add a short bio so people know what you write about.
              </p>
            ) : null}

            <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                Joined {formatJoinedDate(profile.createdAt)}
              </span>
            </div>

            {/* Stats row */}
            <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-[var(--border-subtle)] pt-4 text-sm">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {profile.postsCount}
                </span>
                <span className="text-xs text-[var(--text-secondary)]">Pings</span>
              </div>
              <Link
                href={`/${profile.username}/following`}
                className="flex items-baseline gap-1.5 transition-colors hover:text-[var(--accent)]"
              >
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {profile.followingCount}
                </span>
                <span className="text-xs text-[var(--text-secondary)]">Following</span>
              </Link>
              <Link
                href={`/${profile.username}/followers`}
                className="flex items-baseline gap-1.5 transition-colors hover:text-[var(--accent)]"
              >
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {profile.followersCount}
                </span>
                <span className="text-xs text-[var(--text-secondary)]">Followers</span>
              </Link>
            </div>
          </div>

          {/* Sliding-underline tabs */}
          <div
            role="tablist"
            aria-label="Profile sections"
            className="grid grid-cols-3 border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            {(
              [
                { key: 'posts', label: 'Pings' },
                { key: 'replies', label: 'Replies' },
                { key: 'media', label: 'Media' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative py-3 text-xs font-semibold tracking-wide transition-colors ${
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                  {active ? (
                    <span className="absolute inset-x-6 bottom-0 h-0.5 rounded-full bg-[var(--accent)]" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Tab content */}
          {activeTab === 'replies' ? (
            replies.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                  No replies yet
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Replies from this account will appear here.
                </p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {replies.map((reply) => (
                    <Link
                      key={reply.id}
                      href={`/post/${reply.postId}`}
                      className="block px-5 py-4 transition-colors hover:bg-[var(--bg-surface)]"
                    >
                      <div className="mb-2 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <CornerDownRight className="h-3.5 w-3.5 text-[var(--accent)]" />
                        <span>Replying to</span>
                        <span className="font-mono text-[var(--text-secondary)]">
                          @{reply.post.author.username}
                        </span>
                        <span className="truncate text-[var(--text-muted)]">
                          · {reply.post.content}
                        </span>
                      </div>

                      <div className="flex items-start gap-3">
                        <ProfileAvatar
                          avatarUrl={reply.author.avatarUrl}
                          fullName={reply.author.fullName}
                          username={reply.author.username}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {reply.author.fullName}
                            </span>
                            <span className="truncate font-mono text-xs text-[var(--text-muted)]">
                              @{reply.author.username}
                            </span>
                            <span className="text-[var(--text-muted)]">·</span>
                            <time
                              dateTime={reply.createdAt}
                              className="shrink-0 font-mono text-xs text-[var(--text-muted)]"
                            >
                              {formatRelativeTime(reply.createdAt)}
                            </time>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[var(--text-primary)]">
                            {reply.content}
                          </p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>

                {repliesFeed?.hasMore ? (
                  <div className="border-t border-[var(--border-subtle)] p-5 text-center">
                    <button
                      type="button"
                      onClick={() => void handleLoadMoreReplies()}
                      disabled={loadingMoreReplies}
                      className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
                    >
                      {loadingMoreReplies ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {loadingMoreReplies ? 'Loading...' : 'Load more'}
                    </button>
                  </div>
                ) : null}
              </>
            )
          ) : displayedPosts.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <FileText className="h-5 w-5" />
              </div>
              <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                {activeTab === 'media' ? 'No media pings yet' : 'No pings yet'}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {activeTab === 'media'
                  ? 'Pings with attached images will appear here.'
                  : 'Published pings will appear right here.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {displayedPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onDeleted={(deletedId) => {
                    setPosts((prev) => prev.filter((item) => item.id !== deletedId));
                    setProfile((prev) =>
                      prev ? { ...prev, postsCount: Math.max(0, prev.postsCount - 1) } : prev,
                    );
                  }}
                />
              ))}
            </div>
          )}

          {activeTab === 'posts' && postsFeed?.hasMore ? (
            <div className="border-t border-[var(--border-subtle)] p-5 text-center">
              <button
                type="button"
                onClick={() => void handleLoadMorePosts()}
                disabled={loadingMorePosts}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
              >
                {loadingMorePosts ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loadingMorePosts ? 'Loading...' : 'Load more'}
              </button>
            </div>
          ) : null}

          {editOpen && viewer ? (
            <EditProfileModal
              user={viewer}
              onClose={() => setEditOpen(false)}
              onSaved={handleSaved}
            />
          ) : null}
        </>
      )}
    </AppShell>
  );
}
