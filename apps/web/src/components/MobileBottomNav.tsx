'use client';

import { Bell, Bookmark, Home, Search, Settings, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useNotifications } from './NotificationsProvider';

interface MobileBottomNavProps {
  username?: string;
}

export function MobileBottomNav({ username }: MobileBottomNavProps) {
  const pathname = usePathname();
  const { unreadCount } = useNotifications();
  const displayBadge = unreadCount > 99 ? '99+' : String(unreadCount);

  const items = [
    { href: '/home', label: 'Feed', icon: Home, active: pathname === '/home' },
    { href: '/explore', label: 'Explore', icon: Search, active: pathname === '/explore' },
    {
      href: '/notifications',
      label: 'Alerts',
      icon: Bell,
      active: pathname === '/notifications',
      badge: unreadCount > 0 ? displayBadge : null,
    },
    {
      href: '/bookmarks',
      label: 'Saved',
      icon: Bookmark,
      active: pathname === '/bookmarks',
    },
    ...(username
      ? [
          {
            href: `/${username}`,
            label: 'Profile',
            icon: User,
            active: pathname === `/${username}`,
          },
        ]
      : [
          {
            href: '/settings/profile',
            label: 'Settings',
            icon: Settings,
            active: pathname === '/settings/profile',
          },
        ]),
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      style={{ backgroundColor: 'var(--bg-glass)' }}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 px-2 py-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-all active:scale-95 ${
                item.active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="relative">
                <Icon className="h-[18px] w-[18px]" />
                {item.badge ? (
                  <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-1 py-0.5 font-mono text-[9px] font-bold tabular-nums leading-none text-white">
                    {item.badge}
                  </span>
                ) : null}
              </div>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
