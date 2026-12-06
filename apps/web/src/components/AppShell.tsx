'use client';

import type { AuthUserDto, PostDto, TrendingTagDto } from '@ping/shared';
import { Bell, Bookmark, Feather, Home, LogOut, Search, Settings, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ComposeModal } from './ComposeModal';
import { MobileBottomNav } from './MobileBottomNav';
import { NotificationBell } from './NotificationBell';
import { useNotifications } from './NotificationsProvider';
import { PingLogo } from './PingLogo';
import { ProfileAvatar } from './ProfileAvatar';
import { ThemeToggle } from './ThemeToggle';
import { useToast } from './ToastProvider';
import { authApi, searchApi } from '@/lib/api';

interface AppShellProps {
  user: AuthUserDto | null;
  children: ReactNode;
  onPostCreated?: (post: PostDto) => void;
  onSignedOut?: () => void;
}

export function AppShell({ user, children, onPostCreated, onSignedOut }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { unreadCount, socketConnected } = useNotifications();
  const { pushToast } = useToast();
  const [composeOpen, setComposeOpen] = useState(false);
  const [trendingTags, setTrendingTags] = useState<TrendingTagDto[]>([]);
  const gPressedAtRef = useRef<number>(0);

  useEffect(() => {
    let active = true;
    searchApi
      .getTrendingTags({ limit: 5 })
      .then((res) => {
        if (active) setTrendingTags(res.items);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'n' && Date.now() - gPressedAtRef.current < 900) {
        e.preventDefault();
        gPressedAtRef.current = 0;
        router.push('/notifications');
        return;
      }
      if (key === 'h' && Date.now() - gPressedAtRef.current < 900) {
        e.preventDefault();
        gPressedAtRef.current = 0;
        router.push('/home');
        return;
      }
      if (key === 'g') {
        gPressedAtRef.current = Date.now();
        return;
      }
      if (key === 'n') {
        e.preventDefault();
        setComposeOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, router]);

  const handleLogout = async () => {
    await authApi.logout().catch(() => null);
    if (onSignedOut) {
      onSignedOut();
    } else {
      router.replace('/login');
    }
  };

  const displayBadge = unreadCount > 99 ? '99+' : String(unreadCount);

  const navLinks = user
    ? [
        { href: '/home', label: 'Feed', icon: Home, active: pathname === '/home' },
        {
          href: '/explore',
          label: 'Explore',
          icon: Search,
          active: pathname === '/explore',
        },
        {
          href: '/notifications',
          label: 'Notifications',
          icon: Bell,
          active: pathname === '/notifications',
          badge: unreadCount > 0 ? displayBadge : null,
        },
        {
          href: '/bookmarks',
          label: 'Bookmarks',
          icon: Bookmark,
          active: pathname === '/bookmarks',
        },
        {
          href: `/${user.username}`,
          label: 'Profile',
          icon: User,
          active: pathname === `/${user.username}`,
        },
        {
          href: '/settings/profile',
          label: 'Settings',
          icon: Settings,
          active: pathname === '/settings/profile',
        },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Mobile Top Header */}
      <header
        style={{ backgroundColor: 'var(--bg-glass)' }}
        className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 backdrop-blur-xl lg:hidden"
      >
        <PingLogo size="sm" href={user ? '/home' : '/'} />

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => setComposeOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] active:scale-95"
              >
                <Feather className="h-3.5 w-3.5" />
                <span>Ping</span>
              </button>
              <NotificationBell />
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Sign in
            </Link>
          )}
          <ThemeToggle />
        </div>
      </header>

      {/* 3-Zone Desktop Shell */}
      <div className="mx-auto flex max-w-6xl justify-center gap-0 lg:gap-6 lg:px-4">
        {/* Left Sticky Navigation Rail */}
        <aside className="hidden lg:flex lg:w-60 xl:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:sticky lg:top-0 lg:h-screen lg:py-6">
          <div className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <PingLogo size="md" href={user ? '/home' : '/'} />
              <ThemeToggle />
            </div>

            {user ? (
              <>
                <nav aria-label="Primary navigation" className="space-y-1">
                  {navLinks.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                          item.active
                            ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-[18px] w-[18px]" />
                          <span>{item.label}</span>
                        </span>
                        {item.badge ? (
                          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </nav>

                <button
                  type="button"
                  onClick={() => setComposeOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 font-display text-sm font-semibold text-white shadow-[0_6px_20px_rgba(255,77,45,0.28)] transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98]"
                >
                  <Feather className="h-4 w-4" />
                  New Ping
                </button>
              </>
            ) : (
              <div className="space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <p className="font-display text-sm font-semibold">Join the conversation</p>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Create your handle to post, reply, follow, and receive live updates.
                </p>
                <div className="flex flex-col gap-2 pt-1">
                  <Link
                    href="/register"
                    className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-center text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    Create account
                  </Link>
                  <Link
                    href="/login"
                    className="rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-center text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    Sign in
                  </Link>
                </div>
              </div>
            )}
          </div>

          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <Link href={`/${user.username}`} className="flex min-w-0 items-center gap-2.5">
                <ProfileAvatar
                  fullName={user.fullName}
                  username={user.username}
                  avatarUrl={user.avatarUrl}
                  size="sm"
                  className="border-2"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {user.fullName}
                  </p>
                  <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                    @{user.username}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign out"
                className="shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </aside>

        {/* Center Stream */}
        <main className="min-h-screen w-full max-w-[640px] border-x border-[var(--border-subtle)] bg-[var(--bg-surface)] pb-20 lg:pb-8">
          {children}
        </main>

        {/* Right Context Rail */}
        <aside className="hidden xl:block xl:w-72 xl:shrink-0 xl:py-6">
          <div className="sticky top-6 space-y-4">
            {user ? (
              <>
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                      Signal Status
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] font-medium">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          socketConnected
                            ? 'bg-emerald-500 animate-pulse'
                            : 'bg-[var(--text-muted)]'
                        }`}
                      />
                      {socketConnected ? 'Live' : 'Connecting'}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-3">
                    <ProfileAvatar
                      fullName={user.fullName}
                      username={user.username}
                      avatarUrl={user.avatarUrl}
                      size="md"
                      className="border-2"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold">{user.fullName}</p>
                      <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                        @{user.username}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3 text-center">
                    <Link
                      href={`/${user.username}`}
                      className="rounded-lg py-1 hover:bg-[var(--bg-elevated)]"
                    >
                      <p className="font-mono text-sm font-semibold tabular-nums">
                        {user.postsCount ?? 0}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">Pings</p>
                    </Link>
                    <Link
                      href={`/${user.username}/followers`}
                      className="rounded-lg py-1 hover:bg-[var(--bg-elevated)]"
                    >
                      <p className="font-mono text-sm font-semibold tabular-nums">
                        {user.followersCount}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">Followers</p>
                    </Link>
                    <Link
                      href={`/${user.username}/following`}
                      className="rounded-lg py-1 hover:bg-[var(--bg-elevated)]"
                    >
                      <p className="font-mono text-sm font-semibold tabular-nums">
                        {user.followingCount}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">Following</p>
                    </Link>
                  </div>
                </div>

                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    Shortcuts
                  </p>
                  <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
                    <li className="flex items-center justify-between">
                      <span>New Ping</span>
                      <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px]">
                        N
                      </kbd>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Go to Notifications</span>
                      <span className="flex items-center gap-1">
                        <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px]">
                          G
                        </kbd>
                        <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px]">
                          N
                        </kbd>
                      </span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Go to Feed</span>
                      <span className="flex items-center gap-1">
                        <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px]">
                          G
                        </kbd>
                        <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px]">
                          H
                        </kbd>
                      </span>
                    </li>
                  </ul>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <p className="font-display text-sm font-semibold">Ping · Signal &amp; Paper</p>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Real-time public discourse, communities, and threaded conversations.
                </p>
              </div>
            )}

            {trendingTags.length > 0 ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    Trending on Ping
                  </p>
                  <Link
                    href="/explore"
                    className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    See all
                  </Link>
                </div>
                <ul className="mt-3 space-y-2">
                  {trendingTags.map((item) => (
                    <li key={item.tag}>
                      <Link
                        href={`/explore?q=${encodeURIComponent(`#${item.tag}`)}&type=tags`}
                        className="flex items-center justify-between rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--bg-elevated)]"
                      >
                        <span className="truncate text-xs font-semibold text-sky-600 dark:text-sky-400">
                          #{item.tag}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {item.count}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      {user ? <MobileBottomNav username={user.username} /> : null}

      {user ? (
        <ComposeModal
          open={composeOpen}
          user={user}
          onClose={() => setComposeOpen(false)}
          onCreated={(post) => {
            if (onPostCreated) {
              onPostCreated(post);
            } else {
              pushToast({ variant: 'success', title: 'Ping published!' });
            }
          }}
        />
      ) : null}
    </div>
  );
}
