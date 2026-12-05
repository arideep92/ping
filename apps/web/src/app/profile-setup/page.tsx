'use client';

import { AUTH_CONSTANTS, type AuthUserDto } from '@ping/shared';
import { updateProfileSchema } from '@ping/validation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogOut,
  MailCheck,
  PhoneOff,
  UserCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { FormInput } from '@/components/FormInput';
import { PingLogo } from '@/components/PingLogo';
import { ApiClientError, authApi } from '@/lib/api';

export default function ProfileSetupPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((res) => {
        if (!active) return;
        setUser(res.user);
        setFullName(res.user.fullName);
        setBio(res.user.bio ?? '');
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

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);

    const parsed = updateProfileSchema.safeParse({
      fullName,
      bio,
      profileCompleted: true,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please review your profile details');
      return;
    }

    setSaving(true);
    try {
      const res = await authApi.updateProfile(parsed.data);
      setUser(res.user);
      setSavedMsg('Profile setup saved.');
    } catch (error) {
      setErrorMsg(error instanceof ApiClientError ? error.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await authApi.logout();
      router.replace('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07080A] text-[#94A0B8]">
        <Loader2 className="h-5 w-5 animate-spin text-[#1D9BF0]" />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#07080A] text-[#F3F5F8]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(29,155,240,0.12),transparent_70%)]"
      />

      <header className="relative z-10 mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
        <PingLogo size="md" href="/" />
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="inline-flex items-center gap-2 rounded-xl border border-[#232A3B] bg-[#0E1117] px-3.5 py-2 text-xs font-medium text-[#94A0B8] transition-colors hover:border-[#343F57] hover:text-[#F3F5F8] disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </header>

      <main className="relative z-10 mx-auto max-w-2xl px-6 pb-16 pt-6">
        <div className="animate-fade-up rounded-2xl border border-[#1D2330] bg-[#0E1117]/95 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.5)] sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1D2330] pb-6">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#1D9BF0]/12 px-3 py-1 text-xs font-medium text-[#1D9BF0]">
                <UserCheck className="h-3.5 w-3.5" />
                Authenticated session active
              </div>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#F3F5F8]">
                Set up your Ping profile
              </h1>
              <p className="mt-1 text-sm text-[#94A0B8]">
                Signed in as <span className="font-mono text-[#F3F5F8]">@{user.username}</span>
              </p>
            </div>

            {user.profileCompleted ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Profile ready
              </span>
            ) : null}
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#1D2330] bg-[#090B0F] p-3.5">
              <div className="flex items-center justify-between text-xs text-[#66728A]">
                <span>Email</span>
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <MailCheck className="h-3.5 w-3.5" />
                  Verified
                </span>
              </div>
              <p className="mt-1 truncate text-sm font-medium text-[#F3F5F8]">{user.email}</p>
            </div>

            <div className="rounded-xl border border-[#1D2330] bg-[#090B0F] p-3.5">
              <div className="flex items-center justify-between text-xs text-[#66728A]">
                <span>Phone</span>
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <PhoneOff className="h-3.5 w-3.5" />
                  {user.isPhoneVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>
              <p className="mt-1 font-mono text-sm font-medium text-[#F3F5F8]">
                {user.phoneNumber}
              </p>
            </div>
          </div>

          <form onSubmit={handleSave} className="mt-6 space-y-5">
            {errorMsg ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            {savedMsg ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{savedMsg}</span>
              </div>
            ) : null}

            <FormInput
              label="Display name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={saving}
              required
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="bio"
                  className="block text-xs font-medium uppercase tracking-wider text-[#94A0B8]"
                >
                  Bio
                </label>
                <span className="font-mono text-[11px] text-[#66728A]">
                  {bio.length}/{AUTH_CONSTANTS.BIO_MAX_LENGTH}
                </span>
              </div>
              <textarea
                id="bio"
                rows={3}
                maxLength={AUTH_CONSTANTS.BIO_MAX_LENGTH}
                placeholder="Tell people what you're building, reading, or following..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                disabled={saving}
                className="w-full rounded-xl border border-[#232A3B] bg-[#090B0F] px-3.5 py-2.5 text-sm text-[#F3F5F8] placeholder:text-[#556075] focus:border-[#1D9BF0] focus:outline-none focus:ring-2 focus:ring-[#1D9BF0]/20 disabled:opacity-50"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-4 text-xs">
                <Link
                  href="/home"
                  className="inline-flex items-center gap-1 font-medium text-[#1D9BF0] hover:underline"
                >
                  Go to Home feed
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={`/${user.username}`}
                  className="text-[#94A0B8] transition-colors hover:text-[#F3F5F8]"
                >
                  View profile
                </Link>
                <Link
                  href="/settings/profile"
                  className="text-[#94A0B8] transition-colors hover:text-[#F3F5F8]"
                >
                  Avatar &amp; cover settings
                </Link>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1D9BF0] px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#1A8CD8] disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save profile
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
