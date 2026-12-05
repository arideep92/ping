'use client';

import type { AuthUserDto, NotificationPreferencesDto } from '@ping/shared';
import { ArrowLeft, ExternalLink, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { EditProfileForm } from '@/components/EditProfileForm';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useToast } from '@/components/ToastProvider';
import { notificationsApi, usersApi } from '@/lib/api';

const PREF_ITEMS: Array<{
  key: keyof NotificationPreferencesDto;
  label: string;
  description: string;
}> = [
  { key: 'likes', label: 'Likes', description: 'Notify when someone likes your ping.' },
  {
    key: 'replies',
    label: 'Replies',
    description: 'Notify when someone replies to your ping or thread.',
  },
  { key: 'reposts', label: 'Reposts', description: 'Notify when someone reposts your ping.' },
  {
    key: 'follows',
    label: 'New followers',
    description: 'Notify when someone starts following you.',
  },
];

export default function ProfileSettingsPage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [prefs, setPrefs] = useState<NotificationPreferencesDto>({
    likes: true,
    replies: true,
    reposts: true,
    follows: true,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([usersApi.me(), notificationsApi.getPreferences().catch(() => null)])
      .then(([meRes, prefRes]) => {
        if (!active) return;
        setUser(meRes.user);
        if (prefRes) setPrefs(prefRes.preferences);
      })
      .catch(() => {
        if (active) router.replace('/login');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleTogglePref = async (key: keyof NotificationPreferencesDto) => {
    const prev = prefs;
    const nextVal = !prefs[key];
    setPrefs({ ...prefs, [key]: nextVal });

    try {
      const res = await notificationsApi.updatePreferences({ [key]: nextVal });
      setPrefs(res.preferences);
      pushToast({ variant: 'success', title: 'Preferences updated' });
    } catch (error) {
      setPrefs(prev);
      pushToast({
        variant: 'error',
        title: 'Update failed',
        description: error instanceof Error ? error.message : 'Unable to update preferences.',
      });
    }
  };

  if (loading || !user) {
    return (
      <AppShell user={null}>
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} onSignedOut={() => router.replace('/login')}>
      {/* Sticky header */}
      <div className="sticky top-14 z-20 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3.5 backdrop-blur-md lg:top-0">
        <div className="flex items-center gap-3">
          <Link
            href={`/${user.username}`}
            aria-label="Back to profile"
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
            Settings
          </h1>
        </div>

        <Link
          href={`/${user.username}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <span>View profile</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="space-y-6 p-5">
        {/* Identity preview */}
        <section className="flex items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <ProfileAvatar
            avatarUrl={user.avatarUrl}
            fullName={user.fullName}
            username={user.username}
            size="lg"
          />
          <div className="min-w-0">
            <p className="font-display truncate text-base font-bold text-[var(--text-primary)]">
              {user.fullName}
            </p>
            <p className="truncate font-mono text-xs text-[var(--text-muted)]">@{user.username}</p>
            {user.bio ? (
              <p className="mt-1.5 line-clamp-2 text-xs text-[var(--text-secondary)]">{user.bio}</p>
            ) : null}
          </div>
        </section>

        {/* Edit profile form */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h2 className="font-display mb-4 text-sm font-bold text-[var(--text-primary)]">
            Profile details
          </h2>
          <EditProfileForm
            user={user}
            onSaved={(updated) => {
              setUser(updated);
              pushToast({ variant: 'success', title: 'Profile updated' });
            }}
          />
        </section>

        {/* Notification preferences */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Notification preferences
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Choose which real-time alerts Ping sends you.
            </p>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {PREF_ITEMS.map((item) => {
              const checked = prefs[item.key];
              return (
                <div key={item.key} className="flex items-center justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">{item.label}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={item.label}
                    onClick={() => void handleTogglePref(item.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                        checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
