'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { safeGetLocalStorage, safeSetLocalStorage } from '@/lib/storage';

export function ThemeToggle({ showLabel = false }: { showLabel?: boolean }) {
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const saved = safeGetLocalStorage('ping_theme');
    if (saved === 'light') {
      document.documentElement.classList.remove('dark');
      setIsDark(false);
    } else if (saved === 'dark') {
      document.documentElement.classList.add('dark');
      setIsDark(true);
    } else {
      setIsDark(document.documentElement.classList.contains('dark'));
    }
  }, []);

  const toggle = () => {
    const nextDark = !isDark;
    document.documentElement.classList.toggle('dark', nextDark);
    safeSetLocalStorage('ping_theme', nextDark ? 'dark' : 'light');
    setIsDark(nextDark);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Alabaster Print (Light)' : 'Obsidian Studio (Dark)'}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] ${
        showLabel ? 'h-9 px-3 text-xs font-medium' : 'h-9 w-9'
      }`}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      {showLabel ? <span>{isDark ? 'Paper' : 'Obsidian'}</span> : null}
    </button>
  );
}
