'use client';

import type { AuthUserDto } from '@ping/shared';
import { ArrowRight, CheckCircle2, LockKeyhole, MailCheck, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PingLogo } from '@/components/PingLogo';
import { authApi } from '@/lib/api';

export default function WelcomePage() {
  const [currentUser, setCurrentUser] = useState<AuthUserDto | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((res) => {
        if (active) setCurrentUser(res.user);
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07080A] text-[#F3F5F8]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(29,155,240,0.12),transparent_42%),radial-gradient(circle_at_85%_80%,rgba(29,155,240,0.08),transparent_40%)]"
      />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
        <PingLogo size="md" href="/" />
        <nav className="flex items-center gap-3">
          {!checkingSession && currentUser ? (
            <Link
              href="/profile-setup"
              className="inline-flex items-center gap-2 rounded-full bg-[#1D9BF0] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1A8CD8]"
            >
              Continue as @{currentUser.username}
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-full px-4 py-2 text-sm font-medium text-[#94A0B8] transition-colors hover:text-[#F3F5F8]"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-full bg-[#1D9BF0] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1A8CD8]"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-10 sm:px-10 lg:grid-cols-12 lg:pt-16">
        <section className="animate-fade-up lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#1D2330] bg-[#0E1117] px-3.5 py-1.5 text-xs font-medium text-[#94A0B8]">
            <span className="h-2 w-2 rounded-full bg-[#1D9BF0]" />
            Authentication MVP · Web &amp; Android
          </div>

          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-[#F3F5F8] sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
            Conversations, communities, and direct messages — built from the ground up.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#94A0B8] sm:text-lg">
            Ping pairs public discourse with focused communities and private messaging. Start by
            claiming your handle and securing your account with email verification.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            {!checkingSession && currentUser ? (
              <Link
                href="/profile-setup"
                className="inline-flex items-center gap-2 rounded-xl bg-[#1D9BF0] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(29,155,240,0.28)] transition-all hover:bg-[#1A8CD8]"
              >
                Open profile setup
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D9BF0] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(29,155,240,0.28)] transition-all hover:bg-[#1A8CD8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D9BF0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#07080A]"
                >
                  Create your account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-xl border border-[#232A3B] bg-[#0E1117] px-6 py-3 text-sm font-semibold text-[#F3F5F8] transition-colors hover:border-[#343F57] hover:bg-[#131720]"
                >
                  Sign in to Ping
                </Link>
              </>
            )}
          </div>
        </section>

        <section className="animate-fade-up lg:col-span-5">
          <div className="rounded-2xl border border-[#1D2330] bg-[#0E1117]/95 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.5)] sm:p-7">
            <div className="flex items-center justify-between border-b border-[#1D2330] pb-4">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#66728A]">
                Identity &amp; Security Architecture
              </span>
              <span className="rounded-md bg-[#1D9BF0]/15 px-2 py-0.5 font-mono text-[11px] font-medium text-[#1D9BF0]">
                v0.1 MVP
              </span>
            </div>

            <ul className="mt-5 space-y-4">
              <li className="flex items-start gap-3.5">
                <div className="mt-0.5 rounded-lg border border-[#1D2330] bg-[#090B0F] p-2 text-[#1D9BF0]">
                  <MailCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-medium text-[#F3F5F8]">6-Digit Email OTP</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#94A0B8]">
                    Cryptographically random single-use codes with 5-minute expiry, attempt caps,
                    and cooldown protection.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <div className="mt-0.5 rounded-lg border border-[#1D2330] bg-[#090B0F] p-2 text-[#1D9BF0]">
                  <LockKeyhole className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-medium text-[#F3F5F8]">
                    Argon2id &amp; Hardened Sessions
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#94A0B8]">
                    Passwords hashed with Argon2id; web sessions isolated in HttpOnly cookies,
                    mobile tokens stored securely on device.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3.5">
                <div className="mt-0.5 rounded-lg border border-[#1D2330] bg-[#090B0F] p-2 text-[#1D9BF0]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-medium text-[#F3F5F8]">
                    Explicit Verification State
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#94A0B8]">
                    Phone numbers are normalized to E.164 and kept unverified until SMS delivery is
                    integrated.
                  </p>
                </div>
              </li>
            </ul>

            <div className="mt-6 flex items-center gap-2 rounded-xl border border-[#1D2330] bg-[#090B0F] px-3.5 py-2.5 text-xs text-[#94A0B8]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Unified NestJS + PostgreSQL backend shared across Web and Android.</span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
