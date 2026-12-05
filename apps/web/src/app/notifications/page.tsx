'use client';

import type { AuthUserDto, NotificationDto, NotificationsListResult } from '@ping/shared';
import {
  AlertCircle,
  BellOff,
  Check,
  CheckCheck,
  Heart,
  Loader2,
  MessageCircle,
  RefreshCw,
  Repeat2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useNotifications } from '@/components/NotificationsProvider';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useToast } from '@/components/ToastProvider';
import { ApiClientError, notificationsApi, usersApi } from '@/lib/api';
import { formatRelativeTime } from '@/lib/date';

type NotificationFilter = 'all' | 'unread' | 'replies' | 'follows';

function getNotificationCopy(item: NotificationDto): {
  verb: string;
  href: string;
  snippet: string | null;
} {
  switch (item.type) {
    case 'LIKE':
      return {
        verb: 'liked your ping',
        href: item.post && !item.post.deleted ? `/post/${item.post.id}` : `/${item.actor.username}`,
        snippet: item.post?.deleted ? '[Post deleted]' : (item.post?.content ?? null),
      };
    case 'REPOST':
      return {
        verb: 'reposted your ping',
        href: item.post && !item.post.deleted ? `/post/${item.post.id}` : `/${item.actor.username}`,
        snippet: item.post?.deleted ? '[Post deleted]' : (item.post?.content ?? null),
      };
    case 'REPLY':
      return {
        verb: 'replied to your ping',
        href: item.post && !item.post.deleted ? `/post/${item.post.id}` : `/${item.actor.username}`,
        snippet: item.reply?.deleted ? '[Reply deleted]' : (item.reply?.content ?? null),
      };
    case 'REPLY_TO_REPLY':
      return {
        verb: 'replied to your thread',
        href: item.post && !item.post.deleted ? `/post/${item.post.id}` : `/${item.actor.username}`,
        snippet: item.reply?.deleted ? '[Reply deleted]' : (item.reply?.content ?? null),
      };
    case 'FOLLOW':
      return {
        verb: 'started following you',
        href: `/${item.actor.username}`,
        snippet: null,
      };
  }
}

function NotificationMicroBadge({ type }: { type: NotificationDto['type'] }) {
  switch (type) {
    case 'LIKE':
      return (
        <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-rose-500 text-white">
          <Heart className="h-2.5 w-2.5 fill-current" />
        </span>
      );
    case 'REPOST':
      return (
        <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-emerald-500 text-white">
          <Repeat2 className="h-2.5 w-2.5" />
        </span>
      );
    case 'FOLLOW':
      return (
        <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--accent)] text-white">
          <UserPlus className="h-2.5 w-2.5" />
        </span>
      );
    case 'REPLY':
    case 'REPLY_TO_REPLY':
      return (
        <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--bg-canvas)] bg-sky-500 text-white">
          <MessageCircle className="h-2.5 w-2.5" />
        </span>
      );
  }
}

export default function NotificationsPage() {
  const router = useRouter();
  const { unreadCount, setUnreadCount, subscribe } = useNotifications();
  const { pushToast } = useToast();

  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [page, setPage] = useState<NotificationsListResult | null>(null);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [meRes, listRes, countRes] = await Promise.all([
        usersApi.me(),
        notificationsApi.list(),
        notificationsApi.unreadCount(),
      ]);
      setUser(meRes.user);
      setPage(listRes);
      setItems(listRes.items);
      setUnreadCount(countRes.unreadCount);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.replace('/login');
        return;
      }
      setErrorMsg(error instanceof Error ? error.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [router, setUnreadCount]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    return subscribe((event) => {
      if (event.type === 'new') {
        setItems((prev) => {
          if (prev.some((existing) => existing.id === event.notification.id)) {
            return prev;
          }
          return [event.notification, ...prev];
        });
      } else if (event.type === 'read') {
        setItems((prev) =>
          prev.map((item) =>
            item.id === event.payload.id
              ? { ...item, isRead: true, readAt: event.payload.readAt }
              : item,
          ),
        );
      } else if (event.type === 'read-all') {
        setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      } else if (event.type === 'reconnected') {
        void loadNotifications();
      }
    });
  }, [subscribe, loadNotifications]);

  const handleMarkOneRead = async (item: NotificationDto) => {
    if (item.isRead) return;

    const prevItems = items;
    const prevUnread = unreadCount;
    setItems((prev) =>
      prev.map((n) =>
        n.id === item.id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n,
      ),
    );
    setUnreadCount(Math.max(0, prevUnread - 1));

    try {
      const res = await notificationsApi.markRead(item.id);
      setUnreadCount(res.unreadCount);
    } catch {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      pushToast({ variant: 'error', title: 'Could not mark notification as read' });
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    const prevItems = items;
    const prevUnread = unreadCount;

    setMarkingAll(true);
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);

    try {
      const res = await notificationsApi.markAllRead();
      setUnreadCount(res.unreadCount);
      pushToast({ variant: 'success', title: 'All notifications marked read' });
    } catch (error) {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      const message = error instanceof Error ? error.message : 'Unable to mark all as read.';
      setErrorMsg(message);
      pushToast({ variant: 'error', title: 'Action failed', description: message });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDeleteOne = async (item: NotificationDto) => {
    const prevItems = items;
    const prevUnread = unreadCount;

    setItems((prev) => prev.filter((n) => n.id !== item.id));
    if (!item.isRead) {
      setUnreadCount(Math.max(0, prevUnread - 1));
    }

    try {
      const res = await notificationsApi.deleteOne(item.id);
      setUnreadCount(res.unreadCount);
    } catch (error) {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      const message = error instanceof Error ? error.message : 'Unable to delete notification.';
      setErrorMsg(message);
      pushToast({ variant: 'error', title: 'Dismiss failed', description: message });
    }
  };

  const handleClearAll = async () => {
    if (clearingAll || items.length === 0) return;
    const prevItems = items;
    const prevUnread = unreadCount;

    setClearingAll(true);
    setConfirmClearAll(false);
    setItems([]);
    setUnreadCount(0);

    try {
      await notificationsApi.clearAll();
      setPage((prev) => (prev ? { ...prev, items: [], hasMore: false, nextCursor: null } : null));
      pushToast({ variant: 'success', title: 'Notifications cleared' });
    } catch (error) {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      const message = error instanceof Error ? error.message : 'Unable to clear notifications.';
      setErrorMsg(message);
      pushToast({ variant: 'error', title: 'Clear failed', description: message });
    } finally {
      setClearingAll(false);
    }
  };

  const handleLoadMore = async () => {
    if (!page?.hasMore || !page.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const next = await notificationsApi.list(page.nextCursor);
      setPage(next);
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = next.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load more notifications.';
      setErrorMsg(message);
    } finally {
      setLoadingMore(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'unread') return !item.isRead;
      if (filter === 'replies') return item.type === 'REPLY' || item.type === 'REPLY_TO_REPLY';
      if (filter === 'follows') return item.type === 'FOLLOW';
      return true;
    });
  }, [filter, items]);

  return (
    <AppShell user={user} onSignedOut={() => router.replace('/login')}>
      {/* Sticky frosted-glass header */}
      <div className="sticky top-14 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3.5 backdrop-blur-md lg:top-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
              Notifications
            </h1>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white">
                {unreadCount} new
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={markingAll || unreadCount === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-45"
            >
              {markingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              Mark all read
            </button>

            {items.length > 0 ? (
              confirmClearAll ? (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleClearAll()}
                    disabled={clearingAll}
                    className="font-semibold text-rose-500 hover:opacity-80 disabled:opacity-50"
                  >
                    {clearingAll ? 'Clearing...' : 'Confirm'}
                  </button>
                  <span className="text-[var(--text-muted)]">·</span>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-rose-500/40 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              )
            ) : null}
          </div>
        </div>

        {/* Category pills */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'unread', label: unreadCount > 0 ? `Unread (${unreadCount})` : 'Unread' },
              { id: 'replies', label: 'Replies' },
              { id: 'follows', label: 'Follows' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg ? (
        <div className="mx-5 my-4 flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-400">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadNotifications()}
            className="inline-flex items-center gap-1 text-xs font-semibold underline hover:opacity-80"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 5 }, (_, idx) => (
            <div key={idx} className="flex items-start gap-3.5 px-5 py-4">
              <div className="skeleton-shimmer h-10 w-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton-shimmer h-4 w-56 rounded" />
                <div className="skeleton-shimmer h-3.5 w-3/4 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
            <BellOff className="h-5 w-5" />
          </div>
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            {filter === 'unread'
              ? 'All caught up'
              : filter === 'replies'
                ? 'No reply alerts yet'
                : filter === 'follows'
                  ? 'No new followers yet'
                  : 'No notifications yet'}
          </p>
          <p className="mx-auto mt-1.5 max-w-xs text-sm text-[var(--text-secondary)]">
            Likes, replies, reposts, and new followers appear here in real time.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)]">
          {filteredItems.map((item) => {
            const copy = getNotificationCopy(item);
            return (
              <div
                key={item.id}
                className={`group relative flex items-start gap-3.5 px-5 py-4 transition-colors hover:bg-[var(--bg-surface)] ${
                  !item.isRead ? 'border-l-2 border-l-[var(--accent)] bg-[var(--accent-soft)]' : ''
                }`}
              >
                <Link
                  href={`/${item.actor.username}`}
                  onClick={() => void handleMarkOneRead(item)}
                  className="relative shrink-0"
                >
                  <ProfileAvatar
                    avatarUrl={item.actor.avatarUrl}
                    fullName={item.actor.fullName}
                    username={item.actor.username}
                    size="sm"
                  />
                  <span className="absolute -bottom-1 -right-1">
                    <NotificationMicroBadge type={item.type} />
                  </span>
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={copy.href}
                      onClick={() => void handleMarkOneRead(item)}
                      className="text-sm leading-relaxed text-[var(--text-secondary)]"
                    >
                      <span className="font-semibold text-[var(--text-primary)] hover:underline">
                        {item.actor.fullName || item.actor.username}
                      </span>{' '}
                      <span className="font-mono text-xs text-[var(--text-muted)]">
                        @{item.actor.username}
                      </span>{' '}
                      <span>{copy.verb}</span>
                    </Link>

                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>

                  {copy.snippet ? (
                    <Link
                      href={copy.href}
                      onClick={() => void handleMarkOneRead(item)}
                      className="mt-1.5 block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2"
                    >
                      {copy.snippet}
                    </Link>
                  ) : null}
                </div>

                {/* Hover quick actions */}
                <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                  {!item.isRead ? (
                    <button
                      type="button"
                      onClick={() => void handleMarkOneRead(item)}
                      aria-label="Mark as read"
                      title="Mark as read"
                      className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--accent)]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleDeleteOne(item)}
                    aria-label="Dismiss notification"
                    title="Dismiss"
                    className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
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
