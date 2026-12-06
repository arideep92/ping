'use client';

import { AUTH_CONSTANTS, type AuthUserDto } from '@ping/shared';
import { updateUserProfileSchema, usernameSchema } from '@ping/validation';
import { AlertCircle, CheckCircle2, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiClientError, usersApi } from '@/lib/api';
import { uploadFileToImageKit } from '@/lib/imagekit';

interface EditProfileFormProps {
  user: AuthUserDto;
  onSaved: (updated: AuthUserDto) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

type FieldErrors = Partial<
  Record<'fullName' | 'username' | 'bio' | 'avatarUrl' | 'coverImageUrl', string>
>;

type AvailabilityState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'current' }
  | { status: 'available' }
  | { status: 'unavailable'; reason: string };

export function EditProfileForm({
  user,
  onSaved,
  onCancel,
  submitLabel = 'Save changes',
}: EditProfileFormProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? '');
  const [avatarFileId, setAvatarFileId] = useState<string | null>(user.avatarFileId ?? null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);

  const [coverImageUrl, setCoverImageUrl] = useState(user.coverImageUrl ?? '');
  const [coverImageFileId, setCoverImageFileId] = useState<string | null>(
    user.coverImageFileId ?? null,
  );
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverProgress, setCoverProgress] = useState(0);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState<AvailabilityState>({ status: 'current' });

  useEffect(() => {
    setFullName(user.fullName);
    setUsername(user.username);
    setBio(user.bio ?? '');
    setAvatarUrl(user.avatarUrl ?? '');
    setAvatarFileId(user.avatarFileId ?? null);
    setCoverImageUrl(user.coverImageUrl ?? '');
    setCoverImageFileId(user.coverImageFileId ?? null);
  }, [user]);

  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (!clean) {
      setAvailability({ status: 'idle' });
      return;
    }
    if (clean === user.username) {
      setAvailability({ status: 'current' });
      return;
    }

    const localValid = usernameSchema.safeParse(clean);
    if (!localValid.success) {
      setAvailability({
        status: 'unavailable',
        reason: localValid.error.issues[0]?.message ?? 'Invalid username',
      });
      return;
    }

    setAvailability({ status: 'checking' });
    let active = true;
    const timer = setTimeout(() => {
      usersApi
        .checkUsername(clean)
        .then((res) => {
          if (!active) return;
          if (res.available) {
            setAvailability({ status: 'available' });
          } else {
            setAvailability({
              status: 'unavailable',
              reason: res.reason ?? 'This username is already taken',
            });
          }
        })
        .catch(() => {
          if (active) setAvailability({ status: 'idle' });
        });
    }, 320);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [username, user.username]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);
    setFieldErrors({});

    const parsed = updateUserProfileSchema.safeParse({
      fullName,
      username,
      bio,
      avatarUrl,
      avatarFileId: avatarUrl.trim() ? avatarFileId : null,
      coverImageUrl,
      coverImageFileId: coverImageUrl.trim() ? coverImageFileId : null,
    });

    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !next[key]) {
          next[key] = issue.message;
        }
      }
      setFieldErrors(next);
      return;
    }

    if (availability.status === 'unavailable') {
      setFieldErrors({ username: availability.reason });
      return;
    }

    setSaving(true);
    try {
      const result = await usersApi.updateMe(parsed.data);
      setSuccessMsg('Profile updated.');
      onSaved(result.user);
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.details && error.details.length > 0) {
          const next: FieldErrors = {};
          for (const detail of error.details) {
            if (detail.field && !next[detail.field as keyof FieldErrors]) {
              next[detail.field as keyof FieldErrors] = detail.message;
            }
          }
          setFieldErrors(next);
        }
        setFormError(error.message);
      } else {
        setFormError('Unable to save profile changes.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleProfileImageUpload = async (file: File, kind: 'avatar' | 'cover') => {
    setFormError(null);
    setFieldErrors((prev) => ({
      ...prev,
      ...(kind === 'avatar' ? { avatarUrl: undefined } : { coverImageUrl: undefined }),
    }));

    if (kind === 'avatar') {
      setAvatarUploading(true);
      setAvatarProgress(5);
    } else {
      setCoverUploading(true);
      setCoverProgress(5);
    }

    try {
      const result = await uploadFileToImageKit(file, kind, (pct) => {
        if (kind === 'avatar') setAvatarProgress(pct);
        else setCoverProgress(pct);
      });

      if (kind === 'avatar') {
        setAvatarUrl(result.url);
        setAvatarFileId(result.fileId);
      } else {
        setCoverImageUrl(result.url);
        setCoverImageFileId(result.fileId);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to upload image.';
      setFieldErrors((prev) => ({
        ...prev,
        ...(kind === 'avatar' ? { avatarUrl: msg } : { coverImageUrl: msg }),
      }));
    } finally {
      if (kind === 'avatar') setAvatarUploading(false);
      else setCoverUploading(false);
    }
  };

  const inputBase =
    'w-full rounded-xl border bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none disabled:opacity-50';

  const inputNormal =
    'border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-ring)]';
  const inputErr = 'border-rose-500/70 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
          <span>{formError}</span>
        </div>
      ) : null}

      {successMsg ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="edit-fullName"
          className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#94A0B8]"
        >
          Display name
        </label>
        <input
          id="edit-fullName"
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          disabled={saving}
          placeholder="Ada Lovelace"
          className={`${inputBase} ${fieldErrors.fullName ? inputErr : inputNormal}`}
          required
        />
        {fieldErrors.fullName ? (
          <p className="text-xs text-rose-500 dark:text-rose-400">{fieldErrors.fullName}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="edit-username"
          className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#94A0B8]"
        >
          Username
        </label>
        <div
          className={`flex items-center rounded-xl border bg-slate-50 transition-colors dark:bg-[#090B0F] ${
            fieldErrors.username || availability.status === 'unavailable' ? inputErr : inputNormal
          }`}
        >
          <span className="pl-3.5 text-sm text-slate-400 dark:text-[#66728A]">@</span>
          <input
            id="edit-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
            disabled={saving}
            placeholder="ada_lovelace"
            className="w-full bg-transparent px-1.5 py-2.5 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-50 dark:text-[#F3F5F8] dark:placeholder:text-[#556075]"
            required
          />
          {availability.status === 'checking' ? (
            <Loader2 className="mr-3 h-4 w-4 animate-spin text-[#1D9BF0]" />
          ) : null}
        </div>
        {fieldErrors.username ? (
          <p className="text-xs text-rose-500 dark:text-rose-400">{fieldErrors.username}</p>
        ) : availability.status === 'unavailable' ? (
          <p className="text-xs text-rose-500 dark:text-rose-400">{availability.reason}</p>
        ) : availability.status === 'available' ? (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">@{username} is available</p>
        ) : availability.status === 'current' ? (
          <p className="text-xs text-slate-500 dark:text-[#66728A]">Your current handle</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="edit-bio"
            className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#94A0B8]"
          >
            Bio
          </label>
          <span
            className={`font-mono text-[11px] ${
              bio.length > AUTH_CONSTANTS.BIO_MAX_LENGTH
                ? 'text-rose-500'
                : 'text-slate-500 dark:text-[#66728A]'
            }`}
          >
            {bio.length}/{AUTH_CONSTANTS.BIO_MAX_LENGTH}
          </span>
        </div>
        <textarea
          id="edit-bio"
          rows={3}
          maxLength={AUTH_CONSTANTS.BIO_MAX_LENGTH}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          disabled={saving}
          placeholder="Tell people what you're building or following..."
          className={`${inputBase} ${fieldErrors.bio ? inputErr : inputNormal}`}
        />
        {fieldErrors.bio ? (
          <p className="text-xs text-rose-500 dark:text-rose-400">{fieldErrors.bio}</p>
        ) : null}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="edit-avatarUrl"
            className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#94A0B8]"
          >
            Avatar
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleProfileImageUpload(file, 'avatar');
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={saving || avatarUploading}
              onClick={() => avatarInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
            >
              {avatarUploading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Upload className="h-3 w-3" />
              )}
              {avatarUploading
                ? `Uploading ${avatarProgress}%`
                : avatarUrl
                  ? 'Replace'
                  : 'Upload image'}
            </button>
            {avatarUrl ? (
              <button
                type="button"
                disabled={saving || avatarUploading}
                onClick={() => {
                  setAvatarUrl('');
                  setAvatarFileId(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-500 dark:text-[#94A0B8]"
              >
                <X className="h-3 w-3" /> Remove
              </button>
            ) : null}
          </div>
        </div>

        {avatarUrl ? (
          <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={avatarUrl}
              alt="Avatar preview"
              className="h-12 w-12 rounded-full border border-[var(--border-subtle)] object-cover"
            />
            <span className="truncate font-mono text-[11px] text-[var(--text-muted)]">
              {avatarFileId ? 'Uploaded to ImageKit' : avatarUrl}
            </span>
          </div>
        ) : null}

        <input
          id="edit-avatarUrl"
          type="url"
          value={avatarUrl}
          onChange={(e) => {
            setAvatarUrl(e.target.value);
            setAvatarFileId(null);
          }}
          disabled={saving || avatarUploading}
          placeholder="Or paste an external image URL (https://...)"
          className={`${inputBase} ${fieldErrors.avatarUrl ? inputErr : inputNormal}`}
        />
        {fieldErrors.avatarUrl ? (
          <p className="text-xs text-rose-500 dark:text-rose-400">{fieldErrors.avatarUrl}</p>
        ) : null}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="edit-coverImageUrl"
            className="block text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#94A0B8]"
          >
            Cover image
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={coverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleProfileImageUpload(file, 'cover');
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={saving || coverUploading}
              onClick={() => coverInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50"
            >
              {coverUploading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ImageIcon className="h-3 w-3" />
              )}
              {coverUploading
                ? `Uploading ${coverProgress}%`
                : coverImageUrl
                  ? 'Replace'
                  : 'Upload cover'}
            </button>
            {coverImageUrl ? (
              <button
                type="button"
                disabled={saving || coverUploading}
                onClick={() => {
                  setCoverImageUrl('');
                  setCoverImageFileId(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-500 dark:text-[#94A0B8]"
              >
                <X className="h-3 w-3" /> Remove
              </button>
            ) : null}
          </div>
        </div>

        {coverImageUrl ? (
          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverImageUrl} alt="Cover preview" className="h-24 w-full object-cover" />
          </div>
        ) : null}

        <input
          id="edit-coverImageUrl"
          type="url"
          value={coverImageUrl}
          onChange={(e) => {
            setCoverImageUrl(e.target.value);
            setCoverImageFileId(null);
          }}
          disabled={saving || coverUploading}
          placeholder="Or paste an external cover URL (https://...)"
          className={`${inputBase} ${fieldErrors.coverImageUrl ? inputErr : inputNormal}`}
        />
        {fieldErrors.coverImageUrl ? (
          <p className="text-xs text-rose-500 dark:text-rose-400">{fieldErrors.coverImageUrl}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
        ) : null}

        <button
          type="submit"
          disabled={
            saving || avatarUploading || coverUploading || availability.status === 'checking'
          }
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white transition-all hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            submitLabel
          )}
        </button>
      </div>
    </form>
  );
}
