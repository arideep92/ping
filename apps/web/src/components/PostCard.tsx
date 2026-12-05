'use client';

import type { PostDto } from '@ping/shared';
import { Loader2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ProfileAvatar } from './ProfileAvatar';
import { ApiClientError, postsApi } from '@/lib/api';

interface PostCardProps {
  post: PostDto;
  onDeleted?: (postId: string) => void;
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'just now';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h`;
  if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function PostCard({ post, onDeleted }: PostCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await postsApi.delete(post.id);
      onDeleted?.(post.id);
    } catch (error) {
      setDeleteError(error instanceof ApiClientError ? error.message : 'Unable to delete post.');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="border-b border-slate-200 px-4 py-4 transition-colors hover:bg-slate-50/70 sm:px-5 dark:border-[#1D2330] dark:hover:bg-[#0E1117]">
      <div className="flex items-start gap-3.5">
        <Link href={`/${post.author.username}`} className="shrink-0">
          <ProfileAvatar
            fullName={post.author.fullName}
            username={post.author.username}
            avatarUrl={post.author.avatarUrl}
            size="md"
            className="border-2"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link
                href={`/${post.author.username}`}
                className="truncate font-semibold text-slate-900 hover:underline dark:text-[#F3F5F8]"
              >
                {post.author.fullName}
              </Link>
              <Link
                href={`/${post.author.username}`}
                className="truncate font-mono text-xs text-slate-500 dark:text-[#66728A]"
              >
                @{post.author.username}
              </Link>
              <span className="text-slate-400 dark:text-[#4B5569]">·</span>
              <time
                dateTime={post.createdAt}
                title={new Date(post.createdAt).toLocaleString()}
                className="shrink-0 text-xs text-slate-500 dark:text-[#66728A]"
              >
                {formatRelativeTime(post.createdAt)}
              </time>
            </div>

            {post.isOwner ? (
              <div className="shrink-0">
                {confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={deleting}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-[#94A0B8] dark:hover:bg-[#161B24]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={deleting}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                    >
                      {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                      Delete
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete post"
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-500 dark:text-[#66728A] dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : null}
          </div>

          <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-800 dark:text-[#E2E8F0]">
            {post.content}
          </p>

          {post.media.length > 0 ? (
            <div
              className={`mt-3 grid gap-2 ${
                post.media.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
              }`}
            >
              {post.media.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-[#1D2330] dark:bg-[#121722]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.mediaUrl}
                    alt={item.altText ?? 'Post media'}
                    className="max-h-80 w-full object-cover"
                  />
                </div>
              ))}
            </div>
          ) : null}

          {deleteError ? (
            <p role="alert" className="mt-2 text-xs text-rose-500 dark:text-rose-400">
              {deleteError}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}
