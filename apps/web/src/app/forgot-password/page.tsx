'use client';

import { confirmPasswordResetSchema, requestPasswordResetSchema } from '@ping/validation';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { AuthShell } from '@/components/AuthShell';
import { FormInput } from '@/components/FormInput';
import { OtpCodeInput } from '@/components/OtpCodeInput';
import { ApiClientError, authApi } from '@/lib/api';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'confirm'>('request');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const handleRequest = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || submitting) {
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = requestPasswordResetSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid email address');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await authApi.requestPasswordReset(parsed.data);
      setEmail(parsed.data.email);
      setInfoMsg(res.message);
      setStep('confirm');
    } catch (error) {
      setErrorMsg(error instanceof ApiClientError ? error.message : 'Unable to send reset code.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current || submitting) {
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = confirmPasswordResetSchema.safeParse({ email, otp, newPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Check the code and new password');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await authApi.confirmPasswordReset(parsed.data);
      router.push('/login');
    } catch (error) {
      setErrorMsg(error instanceof ApiClientError ? error.message : 'Unable to reset password.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle={
        step === 'request'
          ? 'Enter your verified email address to receive a 6-digit recovery code.'
          : 'Enter the 6-digit code from your email and choose a new password.'
      }
      backHref="/login"
      backLabel="Back to sign in"
      footer={
        <span>
          Remembered your password?{' '}
          <Link href="/login" className="font-medium text-[var(--accent)] hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {infoMsg ? (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{infoMsg}</span>
        </div>
      ) : null}

      {step === 'request' ? (
        <form
          method="post"
          onSubmit={(e) => void handleRequest(e)}
          noValidate
          className="space-y-4"
        >
          <FormInput
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="ada@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={submitting}
            required
          />
          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Send recovery code
          </button>
        </form>
      ) : (
        <form
          method="post"
          onSubmit={(e) => void handleConfirm(e)}
          noValidate
          className="space-y-4"
        >
          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-[#94A0B8]">
              Recovery code
            </label>
            <OtpCodeInput value={otp} onChange={setOtp} disabled={submitting} />
          </div>

          <FormInput
            label="New password"
            autoComplete="new-password"
            allowPasswordToggle
            placeholder="At least 8 chars with letter & number"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={submitting}
            required
          />

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Update password
          </button>
        </form>
      )}
    </AuthShell>
  );
}
