'use client';

import { loginSchema } from '@ping/validation';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { FormInput } from '@/components/FormInput';
import { ApiClientError, authApi } from '@/lib/api';
import { safeSetSessionStorage } from '@/lib/storage';

export default function LoginPage() {
  const router = useRouter();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const submittingRef = useRef(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || submitting) {
      return;
    }
    setErrorMsg(null);
    setNeedsVerification(false);

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter your email or username and password');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await authApi.login(parsed.data);
      router.push(res.user.profileCompleted ? '/home' : '/profile-setup');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMsg(error.message);
        if (error.code === 'ACCOUNT_NOT_VERIFIED') {
          setNeedsVerification(true);
          if (identifier.includes('@')) {
            safeSetSessionStorage('ping_pending_email', identifier.trim().toLowerCase());
          }
        }
      } else {
        setErrorMsg('Unable to sign in right now. Please try again.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Sign in to Ping"
      subtitle="Use your verified email address or @username to continue."
      footer={
        <span>
          New to Ping?{' '}
          <Link href="/register" className="font-medium text-[var(--accent)] hover:underline">
            Create an account
          </Link>
        </span>
      }
    >
      <form method="post" onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-300"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" />
              <span>{errorMsg}</span>
            </div>
            {needsVerification ? (
              <Link
                href="/verify-email"
                onClick={() => {
                  if (identifier.includes('@')) {
                    safeSetSessionStorage('ping_pending_email', identifier.trim().toLowerCase());
                  }
                }}
                className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
              >
                Verify your email now <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>
        ) : null}

        <FormInput
          label="Email or username"
          name="identifier"
          autoComplete="username"
          placeholder="ada@example.com or ada_lovelace"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          disabled={submitting}
          required
        />

        <FormInput
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          allowPasswordToggle
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          required
        />

        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[var(--accent-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in...
            </>
          ) : (
            'Sign in'
          )}
        </button>
      </form>
    </AuthShell>
  );
}
