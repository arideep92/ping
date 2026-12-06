'use client';

import { AUTH_CONSTANTS } from '@ping/shared';
import { verifyEmailSchema } from '@ping/validation';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { FormInput } from '@/components/FormInput';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { ApiClientError, authApi } from '@/lib/api';
import { safeGetSessionStorage, safeRemoveSessionStorage } from '@/lib/storage';

export default function VerifyEmailPage() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    const storedEmail = safeGetSessionStorage('ping_pending_email');
    const resolved = (storedEmail || '').trim().toLowerCase();
    if (resolved) {
      setEmail(resolved);
      setCooldown(AUTH_CONSTANTS.OTP_RESEND_COOLDOWN_SECONDS);
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleVerify = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || submitting) {
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = verifyEmailSchema.safeParse({ email, otp });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid email and 6-digit code');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await authApi.verifyEmail(parsed.data);
      safeRemoveSessionStorage('ping_pending_email');
      router.push('/profile-setup');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMsg(error.message);
      } else {
        setErrorMsg('Unable to verify your email right now.');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Enter your email address first.');
      return;
    }

    setResending(true);
    try {
      const res = await authApi.sendOtp({
        email: email.trim().toLowerCase(),
        purpose: 'EMAIL_VERIFICATION',
      });
      setCooldown(res.cooldownSeconds);
      setInfoMsg('A fresh 6-digit verification code has been sent.');
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.retryAfterSeconds) {
          setCooldown(error.retryAfterSeconds);
        }
        setErrorMsg(error.message);
      } else {
        setErrorMsg('Failed to resend verification code.');
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Enter the 6-digit code sent to your inbox. Codes expire in 5 minutes and work once."
      backHref="/register"
      backLabel="Change details"
      footer={
        <span>
          Already verified?{' '}
          <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form method="post" onSubmit={(e) => void handleVerify(e)} noValidate className="space-y-5">
        {errorMsg ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {infoMsg ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{infoMsg}</span>
          </div>
        ) : null}

        <FormInput
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="ada@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={submitting}
          required
        />

        <div className="space-y-2">
          <label className="block text-xs font-medium uppercase tracking-wider text-[#94A0B8]">
            Verification code
          </label>
          <OtpCodeInput
            value={otp}
            onChange={setOtp}
            disabled={submitting}
            hasError={Boolean(errorMsg)}
          />
        </div>

        <button
          type="submit"
          disabled={submitting || otp.length < 6}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[var(--accent-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying...
            </>
          ) : (
            'Verify & continue'
          )}
        </button>

        <div className="flex items-center justify-between pt-1 text-xs">
          <span className="text-[#66728A]">Didn&apos;t receive a code?</span>
          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
            className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] transition-opacity hover:underline disabled:cursor-not-allowed disabled:text-[var(--text-muted)] disabled:no-underline"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
            {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
