'use client';

import type { AuthUserDto } from '@ping/shared';
import { ArrowLeft, ExternalLink, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EditProfileForm } from '@/components/EditProfileForm';
import { PingLogo } from '@/components/PingLogo';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { ThemeToggle } from '@/components/ThemeToggle';
import { usersApi } from '@/lib/api';

export default function ProfileSettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    usersApi
      .me()
      .then((res) => {
        if (active) setUser(res.user);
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

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#07080A]">
        <Loader2 className="h-5 w-5 animate-spin text-[#1D9BF0]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#07080A] dark:text-[#F3F5F8]">
      <header className="border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-[#1D2330] dark:bg-[#07080A]/85">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Link
              href={`/${user.username}`}
              aria-label="Back to profile"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#94A0B8] dark:hover:bg-[#12161F] dark:hover:text-[#F3F5F8]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <PingLogo size="sm" href="/" />
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              href={`/${user.username}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1D2330] dark:bg-[#0E1117] dark:text-[#94A0B8] dark:hover:text-[#F3F5F8]"
            >
              View profile
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        <div className="animate-fade-up space-y-6">
          {/* Live Profile Header Preview */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1D2330] dark:bg-[#0E1117]">
            <div className="h-32 w-full bg-slate-200 dark:bg-[#121722]">
              {user.coverImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.coverImageUrl}
                  alt="Current cover"
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
            <div className="px-6 pb-5">
              <div className="-mt-10 flex items-end justify-between">
                <ProfileAvatar
                  fullName={user.fullName}
                  username={user.username}
                  avatarUrl={user.avatarUrl}
                  size="lg"
                  className="border-white dark:border-[#0E1117]"
                />
              </div>
              <div className="mt-3">
                <h1 className="text-lg font-semibold">{user.fullName}</h1>
                <p className="font-mono text-xs text-slate-500 dark:text-[#66728A]">
                  @{user.username}
                </p>
                {user.bio ? (
                  <p className="mt-2 text-sm text-slate-600 dark:text-[#94A0B8]">{user.bio}</p>
                ) : null}
              </div>
            </div>
          </section>

          {/* Edit Form Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1D2330] dark:bg-[#0E1117]">
            <div className="mb-5 border-b border-slate-200 pb-4 dark:border-[#1D2330]">
              <h2 className="text-lg font-semibold">Profile settings</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#94A0B8]">
                Update how your public profile appears across Ping.
              </p>
            </div>

            <EditProfileForm
              user={user}
              onSaved={(updated) => setUser(updated)}
              submitLabel="Save profile"
            />
          </section>
        </div>
      </main>
    </div>
  );
}
