'use client';

import type { FollowActionResult } from '@ping/shared';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiClientError, followApi } from '@/lib/api';

interface FollowButtonProps {
  username: string;
  initialFollowing: boolean;
  isSelf?: boolean;
  size?: 'sm' | 'md';
  onUpdated?: (result: FollowActionResult) => void;
  onError?: (message: string) => void;
}

export function FollowButton({
  username,
  initialFollowing,
  isSelf = false,
  size = 'md',
  onUpdated,
  onError,
}: FollowButtonProps) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [pending, setPending] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    setFollowing(initialFollowing);
  }, [initialFollowing]);

  if (isSelf) {
    return null;
  }

  const handleClick = async () => {
    if (pending) return;
    setPending(true);
    try {
      const result = following
        ? await followApi.unfollow(username)
        : await followApi.follow(username);
      setFollowing(result.following);
      onUpdated?.(result);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push('/login');
        return;
      }
      const message =
        error instanceof ApiClientError ? error.message : 'Unable to update follow status.';
      onError?.(message);
    } finally {
      setPending(false);
    }
  };

  const sizeClass = size === 'sm' ? 'px-3.5 py-1.5 text-xs' : 'px-4 py-2 text-sm';

  if (following) {
    return (
      <button
        type="button"
        onClick={handleClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        disabled={pending}
        aria-label={`Unfollow @${username}`}
        className={`inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-full border font-semibold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass} ${
          hovered
            ? 'border-rose-500/50 bg-rose-500/10 text-rose-500'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
        }`}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        <span>{hovered ? 'Unfollow' : 'Following'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-label={`Follow @${username}`}
      className={`inline-flex min-w-[88px] items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] font-semibold text-white transition-all hover:bg-[var(--accent-hover)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass}`}
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
      <span>Follow</span>
    </button>
  );
}
