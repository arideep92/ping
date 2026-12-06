'use client';

import type { AuthUserDto } from '@ping/shared';
import {
  ArrowRight,
  Bell,
  Bookmark,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Layers,
  MessageCircle,
  Repeat2,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PingLogo } from '@/components/PingLogo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { authApi } from '@/lib/api';

const FEATURES = [
  {
    icon: Layers,
    eyebrow: 'FEED',
    title: 'Chronological clarity',
    description:
      'Read pings from the people you follow in the exact order they were shared. No hidden ranking or engagement bait.',
  },
  {
    icon: ImageIcon,
    eyebrow: 'MEDIA',
    title: 'Up to 4-image galleries',
    description:
      'Drag, drop, or paste images directly into your composer with accessible alt-text and a keyboard-driven lightbox.',
  },
  {
    icon: ExternalLink,
    eyebrow: 'LINKS',
    title: 'Clean editorial previews',
    description:
      'Drop any link to unfurl a crisp title, summary, and thumbnail card so readers know what they are clicking.',
  },
  {
    icon: Bell,
    eyebrow: 'LIVE',
    title: 'Real-time conversations',
    description:
      'Follow nested reply threads, save pings to private bookmarks, and receive instant alerts as replies arrive.',
  },
] as const;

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
    <div className="relative min-h-screen overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Subtle atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_65%_45%_at_18%_8%,var(--accent-soft),transparent_65%),radial-gradient(ellipse_50%_40%_at_85%_85%,var(--accent-soft),transparent_70%)]"
      />

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5 sm:px-10">
          <div className="flex items-center gap-8">
            <PingLogo size="md" href="/" />
            <nav className="hidden items-center gap-6 text-xs font-medium text-[var(--text-secondary)] md:flex">
              <a href="#features" className="transition-colors hover:text-[var(--text-primary)]">
                Features
              </a>
              <a href="#preview" className="transition-colors hover:text-[var(--text-primary)]">
                Experience
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {!checkingSession && currentUser ? (
              <>
                <Link
                  href={`/${currentUser.username}`}
                  className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] sm:inline-flex"
                >
                  @{currentUser.username}
                </Link>
                <Link
                  href="/home"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  Open Feed
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-full px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  Get started
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-6 sm:px-10">
        {/* Hero */}
        <section className="grid items-center gap-12 pb-16 pt-12 lg:grid-cols-12 lg:gap-10 lg:pb-24 lg:pt-20">
          <div className="animate-fade-up lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-wide text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
              SOCIAL WITHOUT THE NOISE
            </div>

            <h1 className="font-display mt-6 text-4xl font-bold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.5rem] lg:leading-[1.06]">
              Say what matters.
              <br />
              <span className="text-[var(--accent)]">Read who you choose.</span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              Ping is a calm, fast space for short-form writing, photo galleries, and real-time
              conversations—built around the people you actually follow.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              {!checkingSession && currentUser ? (
                <>
                  <Link
                    href="/home"
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98]"
                  >
                    Open your feed
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href={`/${currentUser.username}`}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                  >
                    View profile
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98]"
                  >
                    Create free account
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

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-subtle)] pt-6 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                Chronological feed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
                4-image galleries
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Bookmark className="h-3.5 w-3.5 text-[var(--accent)]" />
                Private bookmarks
              </span>
            </div>
          </div>

          {/* Product Feed Preview Showcase */}
          <div id="preview" className="animate-fade-up relative lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
              {/* Mock App Top Bar */}
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                  <span className="font-display text-xs font-bold tracking-tight text-[var(--text-primary)]">
                    Home Stream
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live
                </span>
              </div>

              {/* Sample Ping 1: Editorial Link Card */}
              <div className="border-b border-[var(--border-subtle)] p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] font-display text-sm font-bold text-[var(--accent)]">
                    MC
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        Maya Chen
                      </span>
                      <span className="font-mono text-xs text-[var(--text-muted)]">@mayachen</span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="font-mono text-xs text-[var(--text-muted)]">4m</span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">
                      Published our field notes on building calm, chronological feeds that respect
                      your attention.
                    </p>

                    <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        <ExternalLink className="h-3 w-3 text-[var(--accent)]" />
                        journal.ping.social
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[var(--text-primary)]">
                        Designing Signal &amp; Paper: Quiet Interfaces for Fast Thought
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
                        Why tonal hierarchy and real-time threads beat algorithmic clutter.
                      </p>
                    </div>

                    <div className="mt-3 flex items-center gap-6 text-xs text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span className="font-mono tabular-nums">14</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-emerald-500">
                        <Repeat2 className="h-3.5 w-3.5" />
                        <span className="font-mono tabular-nums">8</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-rose-500">
                        <Heart className="h-3.5 w-3.5 fill-current" />
                        <span className="font-mono tabular-nums">64</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sample Ping 2: 2-image visual strip */}
              <div className="p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-display text-sm font-bold text-[var(--text-primary)]">
                    AR
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        Arjun Rao
                      </span>
                      <span className="font-mono text-xs text-[var(--text-muted)]">@arjun</span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="font-mono text-xs text-[var(--text-muted)]">18m</span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-primary)]">
                      Morning light across the studio desk before shipping the new release.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-1.5 overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
                      <div className="relative h-24 bg-[linear-gradient(135deg,var(--bg-elevated),var(--accent-soft))]">
                        <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                          ALT
                        </span>
                      </div>
                      <div className="h-24 bg-[linear-gradient(225deg,var(--bg-elevated),var(--border-strong))]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Live Toast Accent */}
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 shadow-lg sm:ml-auto sm:max-w-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                  <Bell className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Maya replied to your ping
                  </p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">Just now</p>
                </div>
              </div>
              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section id="features" className="border-t border-[var(--border-subtle)] py-16 lg:py-20">
          <div className="mb-10 max-w-xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
              Why Ping
            </p>
            <h2 className="font-display mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              Everything you need for thoughtful conversation.
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--text-muted)]">
                      {feature.eyebrow}
                    </span>
                  </div>
                  <h3 className="font-display mt-4 text-base font-bold text-[var(--text-primary)]">
                    {feature.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="pb-16">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 sm:flex-row sm:items-center sm:p-10">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Ready to send your first ping?
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Join in under a minute and curate a feed you actually enjoy reading.
              </p>
            </div>
            <Link
              href={!checkingSession && currentUser ? '/home' : '/register'}
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              {!checkingSession && currentUser ? 'Go to Home Feed' : 'Create your account'}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 sm:px-10">
          <PingLogo size="sm" href="/" />
          <p className="font-mono text-xs text-[var(--text-muted)]">
            Signal &amp; Paper · Built for direct conversation
          </p>
        </div>
      </footer>
    </div>
  );
}
