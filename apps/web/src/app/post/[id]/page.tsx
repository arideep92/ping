'use client';

import {
  AUTH_CONSTANTS,
  type AuthUserDto,
  type PostDto,
  type PostRepliesResult,
  type PostReplyDto,
} from '@ping/shared';
import { createReplySchema } from '@ping/validation';
import {
  AlertCircle,
  ArrowLeft,
  CornerDownRight,
  Loader2,
  MessageCircle,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { PostCard } from '@/components/PostCard';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { useToast } from '@/components/ToastProvider';
import { ApiClientError, interactionsApi, postsApi, usersApi } from '@/lib/api';
import { formatRelativeTime } from '@/lib/date';

interface ReplyNodeProps {
  reply: PostReplyDto;
  childrenMap: Map<string, PostReplyDto[]>;
  viewer: AuthUserDto | null;
  depth?: number;
  onReplyCreated: (reply: PostReplyDto, postRepliesCount: number) => void;
  onReplyDeleted: (replyId: string, postRepliesCount: number) => void;
}

function ReplyNode({
  reply,
  childrenMap,
  viewer,
  depth = 0,
  onReplyCreated,
  onReplyDeleted,
}: ReplyNodeProps) {
  const { pushToast } = useToast();
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const childReplies = childrenMap.get(reply.id) ?? [];

  const handleNestedReply = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = createReplySchema.safeParse({ content: replyText });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid reply.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await interactionsApi.replyToReply(reply.id, parsed.data);
      setReplyText('');
      setReplying(false);
      onReplyCreated(res.reply, res.postRepliesCount);
      pushToast({ variant: 'success', title: 'Reply posted' });
    } catch (error) {
      setErrorMsg(error instanceof ApiClientError ? error.message : 'Unable to send reply.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await interactionsApi.deleteReply(reply.id);
      onReplyDeleted(reply.id, res.postRepliesCount);
      pushToast({ variant: 'info', title: 'Reply deleted' });
    } catch (error) {
      setErrorMsg(error instanceof ApiClientError ? error.message : 'Unable to delete reply.');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={
        depth > 0
          ? 'ml-6 border-l border-[var(--border-subtle)] pl-4 sm:ml-10'
          : 'border-b border-[var(--border-subtle)] px-5 py-4'
      }
    >
      <div className="flex items-start gap-3">
        <Link href={`/${reply.author.username}`} className="shrink-0 pt-0.5">
          <ProfileAvatar
            avatarUrl={reply.author.avatarUrl}
            fullName={reply.author.fullName}
            username={reply.author.username}
            size="sm"
          />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href={`/${reply.author.username}`}
                className="truncate text-sm font-semibold text-[var(--text-primary)] hover:underline"
              >
                {reply.author.fullName}
              </Link>
              <Link
                href={`/${reply.author.username}`}
                className="truncate font-mono text-xs text-[var(--text-muted)]"
              >
                @{reply.author.username}
              </Link>
              <span className="text-[var(--text-muted)]">·</span>
              <time
                dateTime={reply.createdAt}
                className="font-mono text-xs text-[var(--text-muted)]"
              >
                {formatRelativeTime(reply.createdAt)}
              </time>
            </div>

            {viewer?.id === reply.authorId ? (
              confirmDelete ? (
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className="rounded-md bg-rose-600 px-2 py-1 font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {deleting ? 'Deleting...' : 'Delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-md px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label="Delete reply"
                  onClick={() => setConfirmDelete(true)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )
            ) : null}
          </div>

          <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[var(--text-primary)]">
            {reply.content}
          </p>

          {viewer && depth < 3 ? (
            <div className="mt-2">
              <button
                type="button"
                onClick={() => {
                  setReplying((prev) => !prev);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--accent)]"
              >
                <CornerDownRight className="h-3.5 w-3.5" />
                Reply
              </button>
            </div>
          ) : null}

          {errorMsg ? <p className="mt-1.5 text-xs text-rose-500">{errorMsg}</p> : null}

          {replying ? (
            <form onSubmit={(e) => void handleNestedReply(e)} className="mt-3 space-y-2.5">
              <textarea
                rows={2}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                maxLength={AUTH_CONSTANTS.POST_MAX_LENGTH}
                placeholder={`Reply to @${reply.author.username}...`}
                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplying(false)}
                  className="rounded-full px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !replyText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Reply
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>

      {childReplies.length > 0 ? (
        <div className="mt-3 space-y-3">
          {childReplies.map((child) => (
            <ReplyNode
              key={child.id}
              reply={child}
              childrenMap={childrenMap}
              viewer={viewer}
              depth={depth + 1}
              onReplyCreated={onReplyCreated}
              onReplyDeleted={onReplyDeleted}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function PostConversationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { pushToast } = useToast();
  const postId = decodeURIComponent(params.id ?? '');

  const [post, setPost] = useState<PostDto | null>(null);
  const [viewer, setViewer] = useState<AuthUserDto | null>(null);
  const [repliesPage, setRepliesPage] = useState<PostRepliesResult | null>(null);
  const [replies, setReplies] = useState<PostReplyDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const [replyContent, setReplyContent] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);

    Promise.all([
      postsApi.getById(postId),
      postsApi.getReplies(postId),
      usersApi.me().catch(() => null),
    ])
      .then(([postRes, repliesRes, meRes]) => {
        if (!active) return;
        setPost(postRes.post);
        setRepliesPage(repliesRes);
        setReplies(repliesRes.items);
        setViewer(meRes?.user ?? null);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiClientError && error.status === 404) {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [postId]);

  const { topLevelReplies, childrenMap } = useMemo(() => {
    const idSet = new Set(replies.map((r) => r.id));
    const map = new Map<string, PostReplyDto[]>();
    const roots: PostReplyDto[] = [];

    for (const r of replies) {
      if (r.parentReplyId && idSet.has(r.parentReplyId)) {
        const list = map.get(r.parentReplyId) ?? [];
        list.push(r);
        map.set(r.parentReplyId, list);
      } else {
        roots.push(r);
      }
    }
    return { topLevelReplies: roots, childrenMap: map };
  }, [replies]);

  const handleSubmitReply = async (e: FormEvent) => {
    e.preventDefault();
    setReplyError(null);

    const parsed = createReplySchema.safeParse({ content: replyContent });
    if (!parsed.success) {
      setReplyError(parsed.error.issues[0]?.message ?? 'Please enter a valid reply.');
      return;
    }

    setSubmittingReply(true);
    try {
      const res = await interactionsApi.createReply(postId, parsed.data);
      setReplyContent('');
      setReplies((prev) => [...prev, res.reply]);
      setPost((prev) => (prev ? { ...prev, repliesCount: res.postRepliesCount } : prev));
      pushToast({ variant: 'success', title: 'Reply posted' });
    } catch (error) {
      setReplyError(error instanceof ApiClientError ? error.message : 'Unable to submit reply.');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleLoadMoreReplies = async () => {
    if (!repliesPage?.hasMore || !repliesPage.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await postsApi.getReplies(postId, repliesPage.nextCursor);
      setRepliesPage(next);
      setReplies((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = next.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <AppShell user={viewer} onSignedOut={() => setViewer(null)}>
      {/* Sticky header */}
      <div className="sticky top-14 z-20 flex items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] px-5 py-3 backdrop-blur-md lg:top-0">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="rounded-lg p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <h1 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
          Thread
        </h1>
      </div>

      {loading ? (
        <div className="p-5">
          <div className="flex items-start gap-3.5">
            <div className="skeleton-shimmer h-12 w-12 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2.5">
              <div className="skeleton-shimmer h-4 w-44 rounded" />
              <div className="skeleton-shimmer h-4 w-full rounded" />
              <div className="skeleton-shimmer h-4 w-2/3 rounded" />
            </div>
          </div>
        </div>
      ) : notFound || !post ? (
        <div className="px-6 py-24 text-center">
          <p className="font-display text-lg font-bold text-[var(--text-primary)]">
            Ping not found
          </p>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            This ping may have been deleted or does not exist.
          </p>
          <Link
            href={viewer ? '/home' : '/'}
            className="mt-6 inline-flex items-center rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
          >
            Return home
          </Link>
        </div>
      ) : (
        <>
          <div className="border-b border-[var(--border-subtle)]">
            <PostCard post={post} onDeleted={() => router.replace('/home')} />
          </div>

          {viewer ? (
            <form
              onSubmit={(e) => void handleSubmitReply(e)}
              className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4"
            >
              <div className="flex items-start gap-3">
                <ProfileAvatar
                  avatarUrl={viewer.avatarUrl}
                  fullName={viewer.fullName}
                  username={viewer.username}
                  size="sm"
                />
                <div className="flex-1">
                  <textarea
                    rows={2}
                    value={replyContent}
                    onChange={(e) => setReplyContent(e.target.value)}
                    maxLength={AUTH_CONSTANTS.POST_MAX_LENGTH}
                    placeholder="Write your reply..."
                    className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />

                  {replyError ? (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-rose-500">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {replyError}
                    </p>
                  ) : null}

                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                      {replyContent.length} / {AUTH_CONSTANTS.POST_MAX_LENGTH}
                    </span>
                    <button
                      type="submit"
                      disabled={submittingReply || !replyContent.trim()}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      {submittingReply ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Reply
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-4 text-center text-sm text-[var(--text-secondary)]">
              <Link href="/login" className="font-semibold text-[var(--accent)] hover:underline">
                Sign in
              </Link>{' '}
              to join the conversation.
            </div>
          )}

          {topLevelReplies.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <MessageCircle className="h-5 w-5" />
              </div>
              <p className="font-display text-sm font-bold text-[var(--text-primary)]">
                No replies yet
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Start the thread above.</p>
            </div>
          ) : (
            <div>
              {topLevelReplies.map((reply) => (
                <ReplyNode
                  key={reply.id}
                  reply={reply}
                  childrenMap={childrenMap}
                  viewer={viewer}
                  onReplyCreated={(created, nextCount) => {
                    setReplies((prev) => [...prev, created]);
                    setPost((prev) => (prev ? { ...prev, repliesCount: nextCount } : prev));
                  }}
                  onReplyDeleted={(deletedId, nextCount) => {
                    setReplies((prev) =>
                      prev.filter(
                        (item) => item.id !== deletedId && item.parentReplyId !== deletedId,
                      ),
                    );
                    setPost((prev) => (prev ? { ...prev, repliesCount: nextCount } : prev));
                  }}
                />
              ))}
            </div>
          )}

          {repliesPage?.hasMore ? (
            <div className="border-t border-[var(--border-subtle)] p-5 text-center">
              <button
                type="button"
                onClick={() => void handleLoadMoreReplies()}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
              >
                {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {loadingMore ? 'Loading...' : 'Load more replies'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
