'use client';

import { AUTH_CONSTANTS, type PostDto } from '@ping/shared';
import { createReplySchema } from '@ping/validation';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  Repeat2,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ProfileAvatar } from './ProfileAvatar';
import { RichPostText } from './RichPostText';
import { useToast } from './ToastProvider';
import { ApiClientError, interactionsApi, postsApi, resolveMediaUrl } from '@/lib/api';
import { formatRelativeTime } from '@/lib/date';
import { getOptimizedImageUrl } from '@/lib/imagekit';

interface PostCardProps {
  post: PostDto;
  onDeleted?: (postId: string) => void;
  onBookmarkRemoved?: (postId: string) => void;
}

export function PostCard({ post, onDeleted, onBookmarkRemoved }: PostCardProps) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [liked, setLiked] = useState(post.isLiked);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [pendingLike, setPendingLike] = useState(false);

  const [reposted, setReposted] = useState(post.isReposted);
  const [repostsCount, setRepostsCount] = useState(post.repostsCount);
  const [pendingRepost, setPendingRepost] = useState(false);

  const [bookmarked, setBookmarked] = useState(post.isBookmarked);
  const [pendingBookmark, setPendingBookmark] = useState(false);

  const [repliesCount, setRepliesCount] = useState(post.repliesCount);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const galleryImages =
    post.attachments.length > 0
      ? post.attachments.map((att) => ({
          id: att.id,
          url: resolveMediaUrl(att.url),
          mediaType: att.mediaType ?? 'IMAGE',
          altText: att.altText,
        }))
      : post.media.map((m) => ({
          id: m.id,
          url: resolveMediaUrl(m.mediaUrl),
          mediaType: m.mediaType,
          altText: m.altText,
        }));

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % galleryImages.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + galleryImages.length) % galleryImages.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, galleryImages.length]);

  useEffect(() => {
    setLiked(post.isLiked);
    setLikesCount(post.likesCount);
    setReposted(post.isReposted);
    setRepostsCount(post.repostsCount);
    setBookmarked(post.isBookmarked);
    setRepliesCount(post.repliesCount);
  }, [post]);

  const handleToggleLike = async () => {
    if (pendingLike) return;
    const prevLiked = liked;
    const prevCount = likesCount;
    const nextLiked = !prevLiked;

    setPendingLike(true);
    setLiked(nextLiked);
    setLikesCount(Math.max(0, prevCount + (nextLiked ? 1 : -1)));
    if (nextLiked) {
      setLikeAnimating(true);
      setTimeout(() => setLikeAnimating(false), 340);
    }

    try {
      const res = nextLiked
        ? await interactionsApi.like(post.id)
        : await interactionsApi.unlike(post.id);
      setLiked(res.liked);
      setLikesCount(res.likesCount);
    } catch (error) {
      setLiked(prevLiked);
      setLikesCount(prevCount);
      if (error instanceof ApiClientError && error.status === 401) {
        router.push('/login');
        return;
      }
      pushToast({
        variant: 'error',
        title: 'Like failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to update like.',
      });
    } finally {
      setPendingLike(false);
    }
  };

  const handleToggleRepost = async () => {
    if (pendingRepost) return;
    const prevReposted = reposted;
    const prevCount = repostsCount;
    const nextReposted = !prevReposted;

    setPendingRepost(true);
    setReposted(nextReposted);
    setRepostsCount(Math.max(0, prevCount + (nextReposted ? 1 : -1)));

    try {
      const res = nextReposted
        ? await interactionsApi.repost(post.id)
        : await interactionsApi.undoRepost(post.id);
      setReposted(res.reposted);
      setRepostsCount(res.repostsCount);
    } catch (error) {
      setReposted(prevReposted);
      setRepostsCount(prevCount);
      if (error instanceof ApiClientError && error.status === 401) {
        router.push('/login');
        return;
      }
      pushToast({
        variant: 'error',
        title: 'Repost failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to update repost.',
      });
    } finally {
      setPendingRepost(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (pendingBookmark) return;
    const prevBookmarked = bookmarked;
    const nextBookmarked = !prevBookmarked;

    setPendingBookmark(true);
    setBookmarked(nextBookmarked);

    try {
      const res = nextBookmarked
        ? await interactionsApi.bookmark(post.id)
        : await interactionsApi.removeBookmark(post.id);
      setBookmarked(res.bookmarked);
      pushToast({
        variant: 'info',
        title: res.bookmarked ? 'Saved to Bookmarks' : 'Removed from Bookmarks',
      });
      if (!res.bookmarked) {
        onBookmarkRemoved?.(post.id);
      }
    } catch (error) {
      setBookmarked(prevBookmarked);
      if (error instanceof ApiClientError && error.status === 401) {
        router.push('/login');
        return;
      }
      pushToast({
        variant: 'error',
        title: 'Bookmark failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to update bookmark.',
      });
    } finally {
      setPendingBookmark(false);
    }
  };

  const handleQuickReply = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = createReplySchema.safeParse({ content: replyText });
    if (!parsed.success) {
      pushToast({
        variant: 'error',
        title: 'Invalid reply',
        description: parsed.error.issues[0]?.message ?? 'Check your reply text.',
      });
      return;
    }

    setReplySubmitting(true);
    try {
      const res = await interactionsApi.createReply(post.id, parsed.data);
      setRepliesCount(res.postRepliesCount);
      setReplyText('');
      setReplyOpen(false);
      pushToast({ variant: 'success', title: 'Reply posted' });
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push('/login');
        return;
      }
      pushToast({
        variant: 'error',
        title: 'Reply failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to send reply.',
      });
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await postsApi.delete(post.id);
      pushToast({ variant: 'info', title: 'Ping deleted' });
      onDeleted?.(post.id);
    } catch (error) {
      pushToast({
        variant: 'error',
        title: 'Delete failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to delete post.',
      });
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <article className="border-b border-[var(--border-subtle)] px-4 py-4 transition-colors hover:bg-[var(--bg-elevated)]/45 sm:px-5">
      {post.repostedBy ? (
        <div className="mb-2.5 flex items-center gap-2 pl-12">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
            <Repeat2 className="h-3 w-3 text-emerald-500" />
            <Link href={`/${post.repostedBy.username}`} className="hover:underline">
              Reposted by @{post.repostedBy.username}
            </Link>
          </span>
        </div>
      ) : null}

      <div className="flex items-start gap-3.5">
        <Link href={`/${post.author.username}`} className="shrink-0">
          <ProfileAvatar
            fullName={post.author.fullName}
            username={post.author.username}
            avatarUrl={post.author.avatarUrl}
            size="md"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link
                href={`/${post.author.username}`}
                className="truncate font-display font-semibold tracking-tight text-[var(--text-primary)] hover:underline"
              >
                {post.author.fullName}
              </Link>
              <Link
                href={`/${post.author.username}`}
                className="truncate font-mono text-xs text-[var(--text-muted)]"
              >
                @{post.author.username}
              </Link>
              <span className="text-[var(--text-muted)]">·</span>
              <Link
                href={`/post/${post.id}`}
                className="shrink-0 font-mono text-xs text-[var(--text-muted)] hover:underline"
              >
                <time dateTime={post.createdAt} title={new Date(post.createdAt).toLocaleString()}>
                  {formatRelativeTime(post.createdAt)}
                </time>
              </Link>
            </div>

            {post.isOwner ? (
              <div className="shrink-0">
                {confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={deleting}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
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
                    className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ) : null}
          </div>

          <div
            role="link"
            tabIndex={0}
            onClick={() => router.push(`/post/${post.id}`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                router.push(`/post/${post.id}`);
              }
            }}
            className="mt-1.5 block cursor-pointer focus:outline-none"
          >
            <RichPostText text={post.content} />
          </div>

          {galleryImages.length > 0 ? (
            <div
              className={`mt-3 grid gap-1.5 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] ${
                galleryImages.length === 1
                  ? 'grid-cols-1'
                  : galleryImages.length === 3
                    ? 'grid-cols-2 grid-rows-2'
                    : 'grid-cols-2'
              }`}
            >
              {galleryImages.map((img, idx) => {
                const tileClass =
                  galleryImages.length === 1
                    ? 'max-h-[420px] w-full'
                    : galleryImages.length === 2
                      ? 'aspect-[4/3] w-full'
                      : galleryImages.length === 3
                        ? idx === 0
                          ? 'row-span-2 h-full min-h-[220px] w-full'
                          : 'aspect-[16/10] w-full'
                        : 'aspect-[16/10] w-full';

                return img.mediaType === 'VIDEO' ? (
                  <div
                    key={img.id}
                    onClick={(e) => e.stopPropagation()}
                    className={`relative overflow-hidden bg-black ${tileClass}`}
                  >
                    <video
                      src={img.url}
                      controls
                      preload="metadata"
                      playsInline
                      className="h-full max-h-[420px] w-full object-contain"
                    />
                  </div>
                ) : (
                  <button
                    key={img.id}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setLightboxIndex(idx);
                    }}
                    aria-label={
                      img.altText ? `View image: ${img.altText}` : `View image ${idx + 1}`
                    }
                    className={`group relative overflow-hidden bg-[var(--bg-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${tileClass}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getOptimizedImageUrl(img.url, { width: 960, quality: 82 })}
                      alt={img.altText ?? 'Post attachment'}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    {img.altText ? (
                      <span
                        title={img.altText}
                        className="absolute bottom-2 left-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white backdrop-blur-xs"
                      >
                        ALT
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          {post.linkPreview ? (
            <a
              href={post.linkPreview.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="mt-3 block overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] transition-colors hover:border-[var(--border-strong)]"
            >
              <div className="flex items-stretch gap-3.5 p-3.5">
                {post.linkPreview.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={post.linkPreview.imageUrl}
                    alt={post.linkPreview.title}
                    className="h-20 w-24 shrink-0 rounded-xl border border-[var(--border-subtle)] object-cover sm:w-28"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <ExternalLink className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                    <span className="truncate">
                      {post.linkPreview.siteName ??
                        (() => {
                          try {
                            return new URL(post.linkPreview.url).hostname.replace(/^www\./, '');
                          } catch {
                            return 'External link';
                          }
                        })()}
                    </span>
                  </p>
                  <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-[var(--text-primary)]">
                    {post.linkPreview.title}
                  </p>
                  {post.linkPreview.description ? (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {post.linkPreview.description}
                    </p>
                  ) : null}
                </div>
              </div>
            </a>
          ) : null}

          {lightboxIndex !== null && galleryImages[lightboxIndex] ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Image lightbox"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
              onClick={() => setLightboxIndex(null)}
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Close lightbox"
                className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-[var(--accent)]"
              >
                <X className="h-5 w-5" />
              </button>

              {galleryImages.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxIndex(
                        (lightboxIndex - 1 + galleryImages.length) % galleryImages.length,
                      );
                    }}
                    aria-label="Previous image"
                    className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxIndex((lightboxIndex + 1) % galleryImages.length);
                    }}
                    aria-label="Next image"
                    className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              ) : null}

              <div
                className="flex max-h-[88vh] max-w-4xl flex-col items-center gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={galleryImages[lightboxIndex]!.url}
                  alt={galleryImages[lightboxIndex]!.altText ?? 'Expanded attachment'}
                  className="max-h-[78vh] max-w-full rounded-xl object-contain"
                />
                <div className="flex items-center gap-3 text-xs text-white/80">
                  {galleryImages.length > 1 ? (
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono tabular-nums">
                      {lightboxIndex + 1} / {galleryImages.length}
                    </span>
                  ) : null}
                  {galleryImages[lightboxIndex]!.altText ? (
                    <p className="max-w-xl text-center text-white/90">
                      {galleryImages[lightboxIndex]!.altText}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {/* Tactile Action Bar */}
          <div className="mt-3 flex items-center justify-between pt-1 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-4 sm:gap-6">
              <button
                type="button"
                onClick={() => setReplyOpen((prev) => !prev)}
                aria-expanded={replyOpen}
                aria-label={`Reply (${repliesCount})`}
                title="Quick reply"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] active:scale-95 ${
                  replyOpen ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : ''
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                <span className="font-mono text-xs tabular-nums">{repliesCount}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleRepost}
                disabled={pendingRepost}
                aria-pressed={reposted}
                aria-label={reposted ? `Undo repost (${repostsCount})` : `Repost (${repostsCount})`}
                title={reposted ? 'Undo repost' : 'Repost'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors active:scale-95 disabled:opacity-60 ${
                  reposted
                    ? 'bg-emerald-500/10 text-emerald-500'
                    : 'hover:bg-emerald-500/10 hover:text-emerald-500'
                }`}
              >
                <Repeat2 className="h-4 w-4" />
                <span className="font-mono text-xs tabular-nums">{repostsCount}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleLike}
                disabled={pendingLike}
                aria-pressed={liked}
                aria-label={liked ? `Unlike (${likesCount})` : `Like (${likesCount})`}
                title={liked ? 'Unlike' : 'Like'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors active:scale-95 disabled:opacity-60 ${
                  liked
                    ? 'bg-rose-500/10 text-rose-500'
                    : 'hover:bg-rose-500/10 hover:text-rose-500'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${liked ? 'fill-current' : ''} ${
                    likeAnimating ? 'animate-heart-pop' : ''
                  }`}
                />
                <span className="font-mono text-xs tabular-nums">{likesCount}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={`/post/${post.id}`}
                className="rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                Thread
              </Link>
              <button
                type="button"
                onClick={handleToggleBookmark}
                disabled={pendingBookmark}
                aria-pressed={bookmarked}
                aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark post'}
                title={bookmarked ? 'Remove bookmark' : 'Save to bookmarks'}
                className={`rounded-lg p-1.5 transition-colors active:scale-95 disabled:opacity-60 ${
                  bookmarked
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          {/* Inline Quick-Reply Drawer */}
          {replyOpen ? (
            <form
              onSubmit={handleQuickReply}
              className="animate-fade-up mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3"
            >
              <textarea
                rows={2}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                disabled={replySubmitting}
                placeholder={`Reply to @${post.author.username}...`}
                className="w-full resize-none bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {replyText.length}/{AUTH_CONSTANTS.POST_MAX_LENGTH}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReplyOpen(false)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      replySubmitting ||
                      replyText.trim().length === 0 ||
                      replyText.length > AUTH_CONSTANTS.POST_MAX_LENGTH
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                  >
                    {replySubmitting ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                    Reply
                  </button>
                </div>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </article>
  );
}
