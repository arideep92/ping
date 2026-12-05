'use client';

import type { AuthUserDto } from '@ping/shared';
import {
  ArrowRight,
  BellRing,
  Bookmark,
  CheckCircle2,
  LockKeyhole,
  MessageSquare,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PingLogo } from '@/components/PingLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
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
    <div className="relative min-h-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_15%_15%,var(--accent-soft),transparent_42%)]"
      />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-6 sm:px-10">
        <PingLogo size="md" href="/" />
        <nav className="flex items-center gap-2.5">
          <ThemeToggle />
          {!checkingSession && currentUser ? (
            <Link
              href="/home"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Open Home
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-full px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-10 sm:px-10 lg:grid-cols-12 lg:pt-16">
        <section className="animate-fade-up lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono text-xs font-medium text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            SIGNAL &amp; PAPER · REAL-TIME MICRO-COMMUNICATION
          </div>

          <h1 className="font-display mt-6 text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.06]">
            Direct thoughts, crisp threads, and{' '}
            <span className="text-[var(--accent)]">zero noise.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            Ping is a focused social network built for fast conversations, chronological feeds,
            private bookmarks, and real-time notifications.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            {!checkingSession && currentUser ? (
              <Link
                href="/home"
                className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Go to timeline
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  Start pinging
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>

          <div className="mt-10 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { icon: MessageSquare, label: 'Threaded replies' },
              { icon: BellRing, label: 'Live Socket.IO alerts' },
              { icon: Bookmark, label: 'Private bookmarks' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-secondary)]"
                >
                  <Icon className="h-4 w-4 text-[var(--accent)]" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="animate-fade-up lg:col-span-5">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-2">
                <LockKeyhole className="h-4 w-4 text-[var(--accent)]" />
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Platform Architecture
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-500">
                <CheckCircle2 className="h-3 w-3" />
                Live
              </span>
            </div>

            <div className="mt-5 space-y-3">
              {[
                {
                  title: 'Obsidian Studio & Alabaster Print',
                  detail: 'Layered tonal surfaces with instant theme switching.',
                },
                {
                  title: 'Real-time /notifications gateway',
                  detail: 'Authenticated Socket.IO delivery with unread sync.',
                },
                {
                  title: 'Strict session security',
                  detail: 'HttpOnly cookies, Argon2id hashing, and Zod validation.',
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4"
                >
                  <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                    {card.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {card.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
