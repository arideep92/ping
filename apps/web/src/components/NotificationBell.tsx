'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useNotifications } from './NotificationsProvider';

export function NotificationBell() {
  const { unreadCount, pulseActive } = useNotifications();
  const displayBadge = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <Link
      href="/notifications"
      aria-label={unreadCount > 0 ? `Notifications (${displayBadge} unread)` : 'Notifications'}
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
    >
      <Bell
        className={`h-4 w-4 transition-transform ${
          pulseActive ? 'scale-110 text-[var(--accent)]' : ''
        }`}
      />
      {unreadCount > 0 ? (
        <span
          className={`absolute -right-1.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[var(--accent)] px-1 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none text-white shadow-sm ${
            pulseActive ? 'ring-4 ring-[var(--accent-ring)]' : ''
          }`}
        >
          {displayBadge}
        </span>
      ) : null}
    </Link>
  );
}
