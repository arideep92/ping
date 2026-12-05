import Link from 'next/link';
import type { ReactNode } from 'react';
import { PingLogo } from './PingLogo';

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
  backLabel = 'Back to welcome',
}: AuthShellProps) {
  return (
    <div className="relative min-h-screen bg-[#07080A] text-[#F3F5F8] flex flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(29,155,240,0.12),transparent_70%)]"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <PingLogo size="md" href="/" />
        <Link
          href={backHref}
          className="text-sm text-[#94A0B8] transition-colors hover:text-[#F3F5F8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D9BF0] rounded px-2 py-1"
        >
          {backLabel}
        </Link>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-12 pt-4 sm:px-6">
        <div className="animate-fade-up w-full max-w-[440px] rounded-2xl border border-[#1D2330] bg-[#0E1117]/95 p-6 shadow-[0_24px_64px_rgba(0,0,0,0.55)] sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-[#F3F5F8]">{title}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#94A0B8]">{subtitle}</p>
          </div>

          {children}

          {footer ? (
            <div className="mt-6 border-t border-[#1D2330] pt-5 text-center text-sm text-[#94A0B8]">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
