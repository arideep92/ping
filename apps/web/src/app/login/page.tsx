'use client';

import { loginSchema } from '@ping/validation';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { FormInput } from '@/components/FormInput';
import { ApiClientError, authApi } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNeedsVerification(false);

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter your email or username and password');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.login(parsed.data);
      router.push(res.user.profileCompleted ? '/home' : '/profile-setup');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMsg(error.message);
        if (error.code === 'ACCOUNT_NOT_VERIFIED') {
          setNeedsVerification(true);
        }
      } else {
        setErrorMsg('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const verifyHref = identifier.includes('@')
    ? `/verify-email?email=${encodeURIComponent(identifier.trim().toLowerCase())}`
    : '/verify-email';

  return (
    <AuthShell
      title="Sign in to Ping"
      subtitle="Use your verified email address or @username to continue."
      footer={
        <span>
          New to Ping?{' '}
          <Link href="/register" className="font-medium text-[#1D9BF0] hover:underline">
            Create an account
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="space-y-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
            {needsVerification ? (
              <Link
                href={verifyHref}
                className="inline-flex items-center gap-1 font-medium text-[#1D9BF0] hover:underline"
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
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          allowPasswordToggle
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={submitting}
          required
        />

        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-xs text-[#94A0B8] hover:text-[#1D9BF0]">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D9BF0] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#1A8CD8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D9BF0] disabled:cursor-not-allowed disabled:opacity-60"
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
