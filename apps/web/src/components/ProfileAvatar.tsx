'use client';

import { useEffect, useState } from 'react';
import { getOptimizedImageUrl } from '@/lib/imagekit';

interface ProfileAvatarProps {
  fullName: string;
  username: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

function getInitials(fullName: string, username: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0]!.length >= 2) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return username.slice(0, 2).toUpperCase() || 'P';
}

export function ProfileAvatar({
  fullName,
  username,
  avatarUrl,
  size = 'lg',
  className = '',
}: ProfileAvatarProps) {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [avatarUrl]);

  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'md'
        ? 'h-11 w-11 text-sm'
        : size === 'xl'
          ? 'h-24 w-24 text-2xl sm:h-28 sm:w-28 sm:text-3xl'
          : 'h-16 w-16 text-lg';

  const showImage = Boolean(avatarUrl && !imageError);
  const targetWidth = size === 'sm' ? 72 : size === 'md' ? 88 : size === 'xl' ? 224 : 128;
  const optimizedSrc = avatarUrl
    ? getOptimizedImageUrl(avatarUrl, { width: targetWidth, height: targetWidth, quality: 80 })
    : null;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-elevated)] ring-1 ring-[var(--border-subtle)] ${sizeClass} ${className}`}
    >
      {showImage && optimizedSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={optimizedSrc}
          alt={`${fullName} (@${username})`}
          loading="lazy"
          onError={() => setImageError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[var(--accent-soft)] font-display font-bold tracking-tight text-[var(--accent)] select-none">
          {getInitials(fullName, username)}
        </div>
      )}
    </div>
  );
}
