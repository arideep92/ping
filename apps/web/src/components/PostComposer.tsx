'use client';

import {
  AUTH_CONSTANTS,
  type AuthUserDto,
  type LinkPreviewMetadata,
  type PostDto,
  type SearchUserDto,
  type TrendingTagDto,
} from '@ping/shared';
import { createPostSchema } from '@ping/validation';
import { AlertCircle, ExternalLink, Image as ImageIcon, Loader2, RotateCw, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { ProfileAvatar } from './ProfileAvatar';
import { useToast } from './ToastProvider';
import { ApiClientError, mediaApi, postsApi, resolveMediaUrl, searchApi } from '@/lib/api';
import { uploadFileToImageKit, validateClientMediaFile } from '@/lib/imagekit';

interface PostComposerProps {
  user: AuthUserDto;
  onCreated: (post: PostDto) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

interface ComposerImageItem {
  localId: string;
  file: File;
  previewUrl: string;
  mediaType: 'IMAGE' | 'VIDEO';
  status: 'uploading' | 'ready' | 'error';
  progress: number;
  attachmentId?: string;
  fileId?: string;
  uploadedUrl?: string;
  altText: string;
  error?: string;
}

const RING_RADIUS = 10;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const UPLOAD_RING_RADIUS = 16;
const UPLOAD_RING_CIRCUMFERENCE = 2 * Math.PI * UPLOAD_RING_RADIUS;
const URL_DETECT_REGEX = /https:\/\/[^\s<>()]+/i;

function extractFirstHttpsUrl(text: string): string | null {
  const match = text.match(URL_DETECT_REGEX);
  if (!match) return null;
  const candidate = match[0].replace(/[.,!?;:)'"]+$/, '');
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

interface ActiveToken {
  kind: 'hashtag' | 'mention';
  prefix: string;
  start: number;
  end: number;
}

function detectActiveToken(text: string, cursorPos: number): ActiveToken | null {
  const before = text.slice(0, cursorPos);
  const match = before.match(/(?:^|[^a-zA-Z0-9_])([#@])([a-zA-Z0-9_]{0,30})$/);
  if (!match) return null;
  const trigger = match[1];
  const prefix = match[2] ?? '';
  const tokenText = `${trigger}${prefix}`;
  const start = before.length - tokenText.length;
  return {
    kind: trigger === '#' ? 'hashtag' : 'mention',
    prefix,
    start,
    end: cursorPos,
  };
}

export function PostComposer({
  user,
  onCreated,
  placeholder = 'Send a signal to the feed...',
  autoFocus = false,
}: PostComposerProps) {
  const { pushToast } = useToast();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [content, setContent] = useState('');
  const [cursorPos, setCursorPos] = useState(0);
  const [tagSuggestions, setTagSuggestions] = useState<TrendingTagDto[]>([]);
  const [userSuggestions, setUserSuggestions] = useState<SearchUserDto[]>([]);
  const [images, setImages] = useState<ComposerImageItem[]>([]);
  const [editingAltId, setEditingAltId] = useState<string | null>(null);
  const [draggingOver, setDraggingOver] = useState(false);

  const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
  const [dismissedUrl, setDismissedUrl] = useState<string | null>(null);
  const [linkPreview, setLinkPreview] = useState<LinkPreviewMetadata | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeToken = useMemo(() => detectActiveToken(content, cursorPos), [content, cursorPos]);

  useEffect(() => {
    if (!activeToken) {
      setTagSuggestions([]);
      setUserSuggestions([]);
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      if (activeToken.kind === 'hashtag') {
        searchApi
          .getTrendingTags({ prefix: activeToken.prefix || undefined, limit: 6 })
          .then((res) => {
            if (active) {
              setTagSuggestions(res.items);
              setUserSuggestions([]);
            }
          })
          .catch(() => null);
      } else {
        searchApi
          .search({ q: activeToken.prefix, type: 'users', limit: 6 })
          .then((res) => {
            if (active) {
              setUserSuggestions(res.users);
              setTagSuggestions([]);
            }
          })
          .catch(() => null);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeToken]);

  const applySuggestion = (replacement: string) => {
    if (!activeToken) return;
    const next = `${content.slice(0, activeToken.start)}${replacement} ${content.slice(activeToken.end)}`;
    const nextPos = activeToken.start + replacement.length + 1;
    setContent(next);
    setCursorPos(nextPos);
    setTagSuggestions([]);
    setUserSuggestions([]);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(nextPos, nextPos);
    });
  };

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  // Revoke object URLs on unmount
  useEffect(() => {
    return () => {
      images.forEach((item) => {
        if (item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced URL detection & link preview unfurling (500ms)
  useEffect(() => {
    const foundUrl = extractFirstHttpsUrl(content);
    setDetectedUrl(foundUrl);

    if (!foundUrl || foundUrl === dismissedUrl || images.length > 0) {
      if (!foundUrl) {
        setLinkPreview(null);
      }
      return;
    }

    if (linkPreview?.url === foundUrl) {
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      setLoadingPreview(true);
      postsApi
        .getLinkPreview(foundUrl)
        .then((res) => {
          if (active) {
            setLinkPreview(res.preview);
          }
        })
        .catch(() => {
          if (active) {
            setLinkPreview(null);
          }
        })
        .finally(() => {
          if (active) {
            setLoadingPreview(false);
          }
        });
    }, 500);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [content, dismissedUrl, images.length, linkPreview?.url]);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  };

  const uploadSingleImage = useCallback(
    async (localId: string, file: File) => {
      setImages((prev) =>
        prev.map((item) =>
          item.localId === localId
            ? { ...item, status: 'uploading', progress: 5, error: undefined }
            : item,
        ),
      );

      try {
        const validated = await uploadFileToImageKit(file, 'post', (pct) => {
          setImages((prev) =>
            prev.map((item) => (item.localId === localId ? { ...item, progress: pct } : item)),
          );
        });

        setImages((prev) =>
          prev.map((item) =>
            item.localId === localId
              ? {
                  ...item,
                  status: 'ready',
                  progress: 100,
                  attachmentId: validated.id,
                  fileId: validated.fileId,
                  uploadedUrl: resolveMediaUrl(validated.url),
                  error: undefined,
                }
              : item,
          ),
        );
      } catch (error) {
        const msg =
          error instanceof ApiClientError || error instanceof Error
            ? error.message
            : 'Upload failed.';
        setImages((prev) =>
          prev.map((item) =>
            item.localId === localId ? { ...item, status: 'error', error: msg } : item,
          ),
        );
        pushToast({ variant: 'error', title: 'Media upload failed', description: msg });
      }
    },
    [pushToast],
  );

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const availableSlots = AUTH_CONSTANTS.POST_MAX_MEDIA - images.length;
      if (availableSlots <= 0) {
        pushToast({
          variant: 'error',
          title: `Maximum ${AUTH_CONSTANTS.POST_MAX_MEDIA} attachments allowed`,
        });
        return;
      }

      const selected = files.slice(0, availableSlots);
      if (files.length > availableSlots) {
        pushToast({
          variant: 'info',
          title: `Only the first ${availableSlots} file${availableSlots === 1 ? '' : 's'} added`,
        });
      }

      for (const file of selected) {
        const check = validateClientMediaFile(file, 'post');
        if (!check.ok) {
          pushToast({
            variant: 'error',
            title: 'Invalid media file',
            description: `${file.name}: ${check.message}`,
          });
          continue;
        }

        const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const previewUrl = URL.createObjectURL(file);

        setImages((prev) => [
          ...prev,
          {
            localId,
            file,
            previewUrl,
            mediaType: check.isVideo ? 'VIDEO' : 'IMAGE',
            status: 'uploading',
            progress: 5,
            altText: '',
          },
        ]);

        void uploadSingleImage(localId, file);
      }
    },
    [images.length, pushToast, uploadSingleImage],
  );

  const handleRemoveImage = (localId: string) => {
    const target = images.find((item) => item.localId === localId);
    if (target?.fileId) {
      void mediaApi.delete(target.fileId).catch(() => null);
    }
    setImages((prev) => {
      const found = prev.find((item) => item.localId === localId);
      if (found?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(found.previewUrl);
      }
      return prev.filter((item) => item.localId !== localId);
    });
    if (editingAltId === localId) {
      setEditingAltId(null);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = Array.from(e.clipboardData.files).filter((f) =>
      f.type.startsWith('image/'),
    );
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void handleFilesSelected(pastedFiles);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!draggingOver) setDraggingOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDraggingOver(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDraggingOver(false);
    if (e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  const trimmedLength = content.trim().length;
  const currentLength = content.length;
  const remaining = AUTH_CONSTANTS.POST_MAX_LENGTH - currentLength;
  const isOverLimit = remaining < 0;
  const isEmpty = trimmedLength === 0;
  const hasUploadingImages = images.some((item) => item.status === 'uploading');
  const readyAttachments = images.filter(
    (item): item is ComposerImageItem & { attachmentId: string } =>
      item.status === 'ready' && Boolean(item.attachmentId),
  );
  const progress = Math.min(currentLength / AUTH_CONSTANTS.POST_MAX_LENGTH, 1);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);

  const showLinkPreviewCard =
    images.length === 0 &&
    Boolean(detectedUrl) &&
    detectedUrl !== dismissedUrl &&
    (loadingPreview || Boolean(linkPreview));

  const submitPost = async () => {
    if (hasUploadingImages) {
      pushToast({ variant: 'info', title: 'Wait for image uploads to finish' });
      return;
    }

    setErrorMsg(null);

    const parsed = createPostSchema.safeParse({
      content,
      ...(readyAttachments.length > 0
        ? {
            attachments: readyAttachments.map((item) => ({
              id: item.attachmentId,
              ...(item.altText.trim() ? { altText: item.altText.trim() } : {}),
            })),
          }
        : {}),
      ...(images.length === 0 && linkPreview && detectedUrl !== dismissedUrl
        ? { linkPreviewUrl: linkPreview.url }
        : {}),
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please check your post content.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await postsApi.create(parsed.data);
      images.forEach((item) => {
        if (item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      setContent('');
      setImages([]);
      setEditingAltId(null);
      setLinkPreview(null);
      setDetectedUrl(null);
      setDismissedUrl(null);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      pushToast({ variant: 'success', title: 'Ping published' });
      onCreated(result.post);
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Unable to publish post right now.';
      setErrorMsg(msg);
      pushToast({ variant: 'error', title: 'Failed to publish', description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitPost();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!submitting && !isEmpty && !isOverLimit && !hasUploadingImages) {
        void submitPost();
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative px-5 py-4 transition-colors ${
        draggingOver ? 'bg-[var(--accent-soft)] ring-2 ring-inset ring-[var(--accent)]' : ''
      }`}
    >
      <div className="flex items-start gap-3.5">
        <ProfileAvatar
          fullName={user.fullName}
          username={user.username}
          avatarUrl={user.avatarUrl}
          size="md"
        />

        <div className="min-w-0 flex-1">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setCursorPos(e.target.selectionEnd ?? e.target.value.length);
              adjustHeight();
            }}
            onClick={(e) => setCursorPos(e.currentTarget.selectionEnd ?? content.length)}
            onKeyUp={(e) => setCursorPos(e.currentTarget.selectionEnd ?? content.length)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholder}
            rows={2}
            disabled={submitting}
            aria-label="Compose a ping"
            className="w-full resize-none bg-transparent text-[15px] leading-[1.6] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
          />

          {(tagSuggestions.length > 0 || userSuggestions.length > 0) && activeToken ? (
            <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
              {tagSuggestions.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => applySuggestion(`#${item.tag}`)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-sky-600 transition-colors hover:border-sky-500/40 dark:text-sky-400"
                >
                  <span>#{item.tag}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {item.count}
                  </span>
                </button>
              ))}
              {userSuggestions.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => applySuggestion(`@${u.username}`)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-purple-600 transition-colors hover:border-purple-500/40 dark:text-purple-400"
                >
                  <span>@{u.username}</span>
                </button>
              ))}
            </div>
          ) : null}

          {/* Attached images thumbnail grid */}
          {images.length > 0 ? (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {images.map((item) => {
                const uploadOffset = UPLOAD_RING_CIRCUMFERENCE * (1 - item.progress / 100);
                const isEditingAlt = editingAltId === item.localId;
                return (
                  <div
                    key={item.localId}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                  >
                    {item.mediaType === 'VIDEO' ? (
                      <video
                        src={item.uploadedUrl ?? item.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className={`h-full w-full object-cover transition-opacity ${
                          item.status === 'uploading' ? 'opacity-45' : 'opacity-100'
                        }`}
                      />
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.uploadedUrl ?? item.previewUrl}
                        alt={item.altText || 'Attachment preview'}
                        className={`h-full w-full object-cover transition-opacity ${
                          item.status === 'uploading' ? 'opacity-45' : 'opacity-100'
                        }`}
                      />
                    )}

                    {item.status === 'uploading' ? (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <svg className="h-10 w-10 -rotate-90" viewBox="0 0 40 40">
                          <circle
                            cx="20"
                            cy="20"
                            r={UPLOAD_RING_RADIUS}
                            fill="none"
                            stroke="rgba(255,255,255,0.25)"
                            strokeWidth="3"
                          />
                          <circle
                            cx="20"
                            cy="20"
                            r={UPLOAD_RING_RADIUS}
                            fill="none"
                            stroke="var(--accent)"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeDasharray={UPLOAD_RING_CIRCUMFERENCE}
                            strokeDashoffset={uploadOffset}
                          />
                        </svg>
                      </div>
                    ) : null}

                    {item.status === 'error' ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-rose-950/85 p-2 text-center text-[11px] text-rose-100">
                        <AlertCircle className="h-4 w-4 text-rose-400" />
                        <span className="line-clamp-2">{item.error ?? 'Failed'}</span>
                        <button
                          type="button"
                          onClick={() => void uploadSingleImage(item.localId, item.file)}
                          className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[var(--accent)]"
                        >
                          <RotateCw className="h-2.5 w-2.5" />
                          Retry
                        </button>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => handleRemoveImage(item.localId)}
                      aria-label="Remove image"
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white transition-colors hover:bg-[var(--accent)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>

                    {item.status === 'ready' ? (
                      <button
                        type="button"
                        onClick={() => setEditingAltId(isEditingAlt ? null : item.localId)}
                        className={`absolute bottom-1.5 left-1.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider transition-colors ${
                          item.altText.trim()
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-black/75 text-white hover:bg-black'
                        }`}
                      >
                        {item.altText.trim() ? 'ALT ✓' : '+ ALT'}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Inline ALT text editor popover */}
          {editingAltId ? (
            <div className="mt-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Image description (ALT)
                </span>
                <button
                  type="button"
                  onClick={() => setEditingAltId(null)}
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  Done
                </button>
              </div>
              <input
                type="text"
                maxLength={AUTH_CONSTANTS.POST_ATTACHMENT_ALT_MAX_LENGTH}
                value={images.find((i) => i.localId === editingAltId)?.altText ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setImages((prev) =>
                    prev.map((item) =>
                      item.localId === editingAltId ? { ...item, altText: val } : item,
                    ),
                  );
                }}
                placeholder="Describe this image for people using screen readers..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          ) : null}

          {/* Auto-detected Link Preview Card */}
          {showLinkPreviewCard ? (
            <div className="relative mt-3 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <button
                type="button"
                onClick={() => {
                  if (detectedUrl) setDismissedUrl(detectedUrl);
                  setLinkPreview(null);
                }}
                aria-label="Dismiss link preview"
                className="absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-[var(--accent)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>

              {loadingPreview && !linkPreview ? (
                <div className="flex items-center gap-3 p-3.5">
                  <div className="skeleton-shimmer h-14 w-14 shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton-shimmer h-3 w-24 rounded" />
                    <div className="skeleton-shimmer h-4 w-3/4 rounded" />
                  </div>
                </div>
              ) : linkPreview ? (
                <div className="flex items-stretch gap-3 p-3.5 pr-9">
                  {linkPreview.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={linkPreview.imageUrl}
                      alt={linkPreview.title}
                      className="h-16 w-20 shrink-0 rounded-xl border border-[var(--border-subtle)] object-cover"
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <ExternalLink className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                      <span className="truncate">{linkPreview.siteName ?? 'Link'}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-sm font-semibold text-[var(--text-primary)]">
                      {linkPreview.title}
                    </p>
                    {linkPreview.description ? (
                      <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {linkPreview.description}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="mt-2.5 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500 dark:text-rose-400"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    void handleFilesSelected(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={submitting || images.length >= AUTH_CONSTANTS.POST_MAX_MEDIA}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach images"
                title={
                  images.length >= AUTH_CONSTANTS.POST_MAX_MEDIA
                    ? 'Maximum 4 images'
                    : 'Attach up to 4 images (or drag & drop / paste)'
                }
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ImageIcon className="h-4 w-4" />
                <span>
                  {images.length > 0
                    ? `${images.length}/${AUTH_CONSTANTS.POST_MAX_MEDIA}`
                    : 'Image'}
                </span>
              </button>
              <span className="hidden font-mono text-[11px] text-[var(--text-muted)] sm:inline">
                ⌘/Ctrl + Enter
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <svg className="h-6 w-6 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
                  <circle
                    cx="12"
                    cy="12"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="2.25"
                  />
                  <circle
                    cx="12"
                    cy="12"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={isOverLimit ? '#ef4444' : remaining <= 20 ? '#f59e0b' : 'var(--accent)'}
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={strokeDashoffset}
                  />
                </svg>
                {remaining <= 20 ? (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isOverLimit ? 'font-semibold text-rose-500' : 'text-amber-500'
                    }`}
                  >
                    {remaining}
                  </span>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={submitting || isEmpty || isOverLimit || hasUploadingImages}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-white transition-all hover:bg-[var(--accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {submitting ? 'Sending...' : 'Ping'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
