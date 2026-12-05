'use client';

import { AUTH_CONSTANTS, type AuthUserDto, type PostDto } from '@ping/shared';
import { createPostSchema, type PostMediaItemInput } from '@ping/validation';
import { AlertCircle, CheckCircle2, Image as ImageIcon, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ProfileAvatar } from './ProfileAvatar';
import { ApiClientError, postsApi } from '@/lib/api';

interface PostComposerProps {
  user: AuthUserDto;
  onCreated: (post: PostDto) => void;
  placeholder?: string;
}

export function PostComposer({
  user,
  onCreated,
  placeholder = "What's happening?",
}: PostComposerProps) {
  const [content, setContent] = useState('');
  const [media] = useState<PostMediaItemInput[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const trimmedLength = content.trim().length;
  const currentLength = content.length;
  const remaining = AUTH_CONSTANTS.POST_MAX_LENGTH - currentLength;
  const isOverLimit = remaining < 0;
  const isEmpty = trimmedLength === 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = createPostSchema.safeParse({
      content,
      ...(media.length > 0 ? { media } : {}),
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check your post content.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await postsApi.create(parsed.data);
      setContent('');
      setSuccessMsg('Post published.');
      onCreated(result.post);
      setTimeout(() => setSuccessMsg(null), 2500);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiClientError ? error.message : 'Unable to publish post right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-b border-slate-200 bg-white px-4 py-4 sm:px-5 dark:border-[#1D2330] dark:bg-[#0B0D12]"
    >
      <div className="flex items-start gap-3.5">
        <ProfileAvatar
          fullName={user.fullName}
          username={user.username}
          avatarUrl={user.avatarUrl}
          size="md"
          className="border-2"
        />

        <div className="min-w-0 flex-1">
          <label htmlFor="post-composer-input" className="sr-only">
            Compose a new post
          </label>
          <textarea
            id="post-composer-input"
            rows={3}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            disabled={submitting}
            placeholder={placeholder}
            aria-invalid={Boolean(errorMsg) || isOverLimit}
            className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60 dark:text-[#F3F5F8] dark:placeholder:text-[#556075]"
          />

          {errorMsg ? (
            <div
              role="alert"
              className="mt-2 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {successMsg ? (
            <div
              role="status"
              className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{successMsg}</span>
            </div>
          ) : null}

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-[#161B26]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled
                aria-label="Media attachments coming soon"
                title="Media uploads will be enabled with R2 storage"
                className="inline-flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-lg text-slate-400 opacity-50 dark:text-[#66728A]"
              >
                <ImageIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 font-mono text-xs">
                <span
                  className={
                    isOverLimit
                      ? 'font-semibold text-rose-500'
                      : remaining <= 20
                        ? 'font-medium text-amber-500'
                        : 'text-slate-400 dark:text-[#66728A]'
                  }
                >
                  {remaining}
                </span>
                <span className="text-slate-300 dark:text-[#2A3346]">·</span>
                <span className="text-slate-400 dark:text-[#66728A]">
                  {currentLength}/{AUTH_CONSTANTS.POST_MAX_LENGTH}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || isEmpty || isOverLimit}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1D9BF0] px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#1A8CD8] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Posting...
                  </>
                ) : (
                  'Post'
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
