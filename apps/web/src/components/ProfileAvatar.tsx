'use client';

import { useEffect, useState } from 'react';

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
        ? 'h-14 w-14 text-base'
        : size === 'xl'
          ? 'h-28 w-28 text-2xl sm:h-32 sm:w-32 sm:text-3xl'
          : 'h-20 w-20 text-xl';

  const showImage = Boolean(avatarUrl && !imageError);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full border-4 border-slate-50 bg-slate-200 dark:border-[#07080A] dark:bg-[#141923] ${sizeClass} ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl!}
          alt={`${fullName} (@${username})`}
          onError={() => setImageError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#1D9BF0]/12 font-semibold tracking-tight text-[#1D9BF0] select-none">
          {getInitials(fullName, username)}
        </div>
      )}
    </div>
  );
}
