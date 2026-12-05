'use client';

import type { AuthUserDto, PostDto, PostFeedResult, PublicUserProfileDto } from '@ping/shared';
import {
  ArrowLeft,
  Calendar,
  FileText,
  Home,
  Loader2,
  LogOut,
  Pencil,
  Settings,
  UserX,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EditProfileModal } from '@/components/EditProfileModal';
import { FollowButton } from '@/components/FollowButton';
import { PingLogo } from '@/components/PingLogo';
import { PostCard } from '@/components/PostCard';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ApiClientError, authApi, postsApi, usersApi } from '@/lib/api';

type TabKey = 'posts' | 'replies' | 'media';

function formatJoinedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default function PublicProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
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

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setErrorMsg(null);
    setCoverError(false);

    Promise.all([
      usersApi.getPublicProfile(rawUsername),
      postsApi.getUserPosts(rawUsername).catch(() => null),
      usersApi.me().catch(() => null),
    ])
      .then(([profileRes, postsRes, meRes]) => {
        if (!active) return;
        setProfile(profileRes.profile);
        setIsOwner(profileRes.isOwner);
        setIsFollowing(profileRes.isFollowing);
        setFollowError(null);
        setPostsFeed(postsRes);
        setPosts(postsRes?.items ?? []);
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
    if (updated.username !== rawUsername.toLowerCase()) {
      router.replace(`/${updated.username}`);
    }
  };

  const handleLogout = async () => {
    await authApi.logout().catch(() => null);
    setViewer(null);
    setIsOwner(false);
  };

  const handleLoadMorePosts = async () => {
    if (!postsFeed?.hasMore || !postsFeed.nextCursor || loadingMorePosts) return;
    setLoadingMorePosts(true);
    try {
      const next = await postsApi.getUserPosts(rawUsername, postsFeed.nextCursor);
      setPostsFeed(next);
      setPosts((prev) => [...prev, ...next.items]);
    } finally {
      setLoadingMorePosts(false);
    }
  };

  const displayedPosts =
    activeTab === 'media'
      ? posts.filter((p) => p.media.length > 0)
      : activeTab === 'replies'
        ? []
        : posts;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07080A] dark:text-[#F3F5F8]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-[#1D2330] dark:bg-[#07080A]/85">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              aria-label="Back to home"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94A0B8] dark:hover:bg-[#12161F] dark:hover:text-[#F3F5F8]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            {profile ? (
              <div>
                <p className="text-sm font-semibold leading-tight">{profile.fullName}</p>
                <p className="text-xs text-slate-500 dark:text-[#66728A]">
                  {profile.postsCount} {profile.postsCount === 1 ? 'post' : 'posts'}
                </p>
              </div>
            ) : (
              <PingLogo size="sm" href="/" />
            )}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {viewer ? (
              <>
                <Link
                  href="/home"
                  aria-label="Home timeline"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1D2330] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:border-[#343F57] dark:hover:text-[#F3F5F8]"
                >
                  <Home className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Home</span>
                </Link>
                <Link
                  href="/settings/profile"
                  aria-label="Profile settings"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1D2330] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:border-[#343F57] dark:hover:text-[#F3F5F8]"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Settings</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1D2330] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:border-[#343F57] dark:hover:text-[#F3F5F8]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="rounded-xl bg-[#1D9BF0] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1A8CD8]"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto min-h-[calc(100vh-57px)] max-w-2xl border-x border-slate-200 bg-white dark:border-[#1D2330] dark:bg-[#0B0D12]">
        {loading ? (
          <div className="animate-pulse">
            <div className="h-44 w-full bg-slate-200 dark:bg-[#141923]" />
            <div className="px-5 pb-6">
              <div className="-mt-14 h-28 w-28 rounded-full border-4 border-white bg-slate-300 dark:border-[#0B0D12] dark:bg-[#1C2331]" />
              <div className="mt-4 h-6 w-44 rounded bg-slate-200 dark:bg-[#181E2B]" />
              <div className="mt-2 h-4 w-28 rounded bg-slate-200 dark:bg-[#141923]" />
              <div className="mt-4 h-4 w-3/4 rounded bg-slate-200 dark:bg-[#141923]" />
              <div className="mt-5 flex gap-5">
                <div className="h-4 w-24 rounded bg-slate-200 dark:bg-[#141923]" />
                <div className="h-4 w-24 rounded bg-slate-200 dark:bg-[#141923]" />
              </div>
            </div>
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
            <div className="mt-6 flex justify-center gap-3">
              <Link
                href="/"
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:border-[#232A3B] dark:hover:bg-[#12161F]"
              >
                Go home
              </Link>
            </div>
          </div>
        ) : errorMsg || !profile ? (
          <div className="px-6 py-16 text-center text-sm text-rose-500 dark:text-rose-400">
            {errorMsg ?? 'Unable to load profile.'}
          </div>
        ) : (
          <div className="animate-fade-up">
            {/* Cover Image */}
            <div className="relative h-40 w-full overflow-hidden bg-slate-200 sm:h-48 dark:bg-[#121722]">
              {profile.coverImageUrl && !coverError ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.coverImageUrl}
                  alt={`${profile.fullName}'s cover`}
                  onError={() => setCoverError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-slate-200/80 dark:bg-[#121722]" />
              )}
            </div>

            {/* Avatar & Actions */}
            <div className="px-5 pb-5">
              <div className="flex items-end justify-between">
                <div className="-mt-14 sm:-mt-16">
                  <ProfileAvatar
                    fullName={profile.fullName}
                    username={profile.username}
                    avatarUrl={profile.avatarUrl}
                    size="xl"
                    className="border-white dark:border-[#0B0D12]"
                  />
                </div>

                {isOwner ? (
                  <div className="pt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-[#2A3346] dark:bg-[#0E1117] dark:text-[#F3F5F8] dark:hover:bg-[#161B26]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit profile
                    </button>
                  </div>
                ) : (
                  <div className="pt-3 flex items-center gap-2">
                    <FollowButton
                      username={profile.username}
                      initialFollowing={isFollowing}
                      isSelf={false}
                      onUpdated={(res) => {
                        setFollowError(null);
                        setIsFollowing(res.following);
                        setProfile((prev) =>
                          prev ? { ...prev, followersCount: res.followersCount } : prev,
                        );
                      }}
                      onError={(msg) => setFollowError(msg)}
                    />
                  </div>
                )}
              </div>

              {followError ? (
                <p role="alert" className="mt-2.5 text-xs text-rose-500 dark:text-rose-400">
                  {followError}
                </p>
              ) : null}

              {/* Identity & Bio */}
              <div className="mt-3.5">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
                  {profile.fullName}
                </h1>
                <p className="font-mono text-sm text-slate-500 dark:text-[#66728A]">
                  @{profile.username}
                </p>

                {profile.bio ? (
                  <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-800 dark:text-[#DCE2EE]">
                    {profile.bio}
                  </p>
                ) : isOwner ? (
                  <p className="mt-3 text-sm italic text-slate-400 dark:text-[#66728A]">
                    Add a bio to tell people about yourself.
                  </p>
                ) : null}

                <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-[#66728A]">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    Joined {formatJoinedDate(profile.createdAt)}
                  </span>
                </div>

                <div className="mt-3.5 flex items-center gap-5 text-sm">
                  <Link
                    href={`/${profile.username}/following`}
                    className="transition-colors hover:underline"
                  >
                    <strong className="font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      {profile.followingCount}
                    </strong>{' '}
                    <span className="text-slate-500 dark:text-[#66728A]">Following</span>
                  </Link>
                  <Link
                    href={`/${profile.username}/followers`}
                    className="transition-colors hover:underline"
                  >
                    <strong className="font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      {profile.followersCount}
                    </strong>{' '}
                    <span className="text-slate-500 dark:text-[#66728A]">Followers</span>
                  </Link>
                </div>
              </div>
            </div>

            {/* Posts Tabs */}
            <div className="grid grid-cols-3 border-y border-slate-200 dark:border-[#1D2330]">
              {(
                [
                  { id: 'posts', label: 'Posts' },
                  { id: 'replies', label: 'Replies' },
                  { id: 'media', label: 'Media' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative py-3.5 text-center text-sm font-medium transition-colors ${
                      active
                        ? 'text-slate-900 dark:text-[#F3F5F8]'
                        : 'text-slate-500 hover:bg-slate-50 dark:text-[#66728A] dark:hover:bg-[#11151E]'
                    }`}
                  >
                    {tab.label}
                    {active ? (
                      <span className="absolute inset-x-1/4 bottom-0 h-0.5 rounded-full bg-[#1D9BF0]" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Posts List / Empty State */}
            {displayedPosts.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-400 dark:border-[#1D2330] dark:bg-[#11151E] dark:text-[#66728A]">
                  <FileText className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                  {activeTab === 'posts'
                    ? 'No posts yet'
                    : activeTab === 'replies'
                      ? 'No replies yet'
                      : 'No media yet'}
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-[#66728A]">
                  {isOwner
                    ? 'When you publish posts on Ping, they will appear here.'
                    : `@${profile.username} hasn't shared anything here yet.`}
                </p>
                {isOwner && activeTab === 'posts' ? (
                  <Link
                    href="/home"
                    className="mt-5 inline-flex items-center rounded-full bg-[#1D9BF0] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1A8CD8]"
                  >
                    Write your first post
                  </Link>
                ) : null}
              </div>
            ) : (
              <div>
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

                {activeTab === 'posts' && postsFeed?.hasMore ? (
                  <div className="p-4 text-center">
                    <button
                      type="button"
                      onClick={handleLoadMorePosts}
                      disabled={loadingMorePosts}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-[#232A3B] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:text-[#F3F5F8]"
                    >
                      {loadingMorePosts ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Load more
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )}
      </main>

      {viewer && isOwner ? (
        <EditProfileModal
          open={editOpen}
          user={viewer}
          onClose={() => setEditOpen(false)}
          onSaved={handleSaved}
        />
      ) : null}
    </div>
  );
}
