'use client';

import { COMMON_COUNTRY_CODES, normalizePhoneNumber } from '@ping/shared';
import { registerSchema } from '@ping/validation';
import { AlertCircle, Check, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { FormInput } from '@/components/FormInput';
import { ApiClientError, authApi } from '@/lib/api';
import { safeSetSessionStorage } from '@/lib/storage';

type FieldErrors = Partial<
  Record<'fullName' | 'username' | 'countryCode' | 'phoneNumber' | 'email' | 'password', string>
>;

export default function RegisterPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [countryCode, setCountryCode] = useState('+1');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const normalizedPhonePreview = useMemo(() => {
    if (!phoneNumber.trim()) return null;
    return normalizePhoneNumber(countryCode, phoneNumber)?.e164 ?? null;
  }, [countryCode, phoneNumber]);

  const passwordChecks = useMemo(
    () => ({
      length: password.length >= 8,
      letter: /[A-Za-z]/.test(password),
      number: /\d/.test(password),
    }),
    [password],
  );

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || submitting) {
      return;
    }
    setFormError(null);
    setFieldErrors({});

    const parsed = registerSchema.safeParse({
      fullName,
      username,
      countryCode,
      phoneNumber,
      email,
      password,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await authApi.register(parsed.data);
      const targetEmail = result.user.email;
      safeSetSessionStorage('ping_pending_email', targetEmail);
      router.push('/verify-email');
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.details && error.details.length > 0) {
          const nextErrors: FieldErrors = {};
          for (const detail of error.details) {
            if (detail.field && !nextErrors[detail.field as keyof FieldErrors]) {
              nextErrors[detail.field as keyof FieldErrors] = detail.message;
            }
          }
          setFieldErrors(nextErrors);
        }
        setFormError(error.message);
      } else {
        setFormError('Something went wrong while creating your account.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Create your Ping account"
      subtitle="Claim your handle and verify your email address to get started."
      footer={
        <span>
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form method="post" onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{formError}</span>
          </div>
        ) : null}

        <FormInput
          label="Full name"
          name="fullName"
          autoComplete="name"
          placeholder="Ada Lovelace"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={fieldErrors.fullName}
          disabled={submitting}
          required
        />

        <FormInput
          label="Username"
          name="username"
          autoComplete="username"
          prefix="@"
          placeholder="ada_lovelace"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
          error={fieldErrors.username}
          hint="3–20 characters: lowercase letters, numbers, or underscores."
          disabled={submitting}
          required
        />

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Phone number
          </label>
          <div className="grid grid-cols-12 gap-2">
            <select
              aria-label="Country code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              disabled={submitting}
              className="col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
            >
              {COMMON_COUNTRY_CODES.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.label}
                </option>
              ))}
            </select>

            <input
              type="tel"
              name="phoneNumber"
              autoComplete="tel-national"
              placeholder="(415) 555-2671"
              aria-label="Phone number"
              aria-invalid={Boolean(fieldErrors.phoneNumber)}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              disabled={submitting}
              className={`col-span-7 rounded-xl border bg-[var(--bg-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none ${
                fieldErrors.phoneNumber
                  ? 'border-rose-500/70 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20'
                  : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-ring)]'
              }`}
            />
          </div>

          {fieldErrors.phoneNumber || fieldErrors.countryCode ? (
            <p role="alert" className="text-xs text-rose-500">
              {fieldErrors.phoneNumber ?? fieldErrors.countryCode}
            </p>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              {normalizedPhonePreview ? (
                <span>
                  Normalized:{' '}
                  <span className="font-mono text-[var(--text-secondary)]">
                    {normalizedPhonePreview}
                  </span>{' '}
                  · Stored unverified until SMS is enabled.
                </span>
              ) : (
                'Stored normalized in E.164 format (SMS verification comes later).'
              )}
            </p>
          )}
        </div>

        <FormInput
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="ada@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          disabled={submitting}
          required
        />

        <div className="space-y-2">
          <FormInput
            label="Password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            allowPasswordToggle
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            disabled={submitting}
            required
          />

          <div className="flex flex-wrap gap-3 text-[11px] text-[#66728A]">
            <span
              className={`inline-flex items-center gap-1 ${
                passwordChecks.length ? 'text-emerald-400' : ''
              }`}
            >
              <Check className="h-3 w-3" /> 8+ chars
            </span>
            <span
              className={`inline-flex items-center gap-1 ${
                passwordChecks.letter ? 'text-emerald-400' : ''
              }`}
            >
              <Check className="h-3 w-3" /> Letter
            </span>
            <span
              className={`inline-flex items-center gap-1 ${
                passwordChecks.number ? 'text-emerald-400' : ''
              }`}
            >
              <Check className="h-3 w-3" /> Number
            </span>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[var(--accent-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            'Continue & verify email'
          )}
        </button>
      </form>
    </AuthShell>
  );
}
