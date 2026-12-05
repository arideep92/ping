'use client';

import { ArrowLeft, Radio, ShieldCheck, Zap } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PingLogo } from './PingLogo';
import { ThemeToggle } from './ThemeToggle';

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  backHref?: string;
  backLabel?: string;
}

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  backHref = '/',
  backLabel = 'Back to Ping',
}: AuthShellProps) {
  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-12">
        {/* Left editorial showcase (desktop) */}
        <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 lg:col-span-6 lg:flex">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[var(--accent)] opacity-10 blur-3xl"
          />

          <div className="relative z-10 flex items-center justify-between">
            <PingLogo size="md" href="/" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              SIGNAL &amp; PAPER
            </span>
          </div>

          <div className="relative z-10 space-y-6">
            <h2 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-[var(--text-primary)]">
              Signal over noise.
              <br />
              <span className="text-[var(--accent)]">Built for direct thought.</span>
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
              An editorial micro-communication platform with real-time threads, private bookmarks,
              and zero algorithmic clutter.
            </p>

            <div className="grid gap-3 pt-2">
              {[
                {
                  icon: Zap,
                  title: 'Real-time Socket.IO stream',
                  desc: 'Instant reply, like, repost, and follower alerts.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Session & OTP hardened',
                  desc: 'Argon2id credentials and verified email ownership.',
                },
                {
                  icon: Radio,
                  title: 'Chronological clarity',
                  desc: 'Follow people you read, not engagement bait.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="relative z-10 font-mono text-[11px] text-[var(--text-muted)]">
            ping.social · Obsidian Studio &amp; Alabaster Print
          </p>
        </aside>

        {/* Right auth card */}
        <div className="relative flex flex-col justify-between px-5 py-8 sm:px-10 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="lg:hidden">
              <PingLogo size="sm" href="/" />
            </div>
            <Link
              href={backHref}
              className="hidden items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] lg:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>
            <ThemeToggle />
          </div>

          <main className="mx-auto my-auto w-full max-w-md py-10">
            <div className="animate-fade-up rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 shadow-xl sm:p-8">
              <div className="mb-6 space-y-1.5">
                <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  {title}
                </h1>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{subtitle}</p>
              </div>

              {children}

              {footer ? (
                <div className="mt-6 border-t border-[var(--border-subtle)] pt-5 text-center text-sm text-[var(--text-secondary)]">
                  {footer}
                </div>
              ) : null}
            </div>
          </main>

          <div className="text-center lg:hidden">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
