'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';

interface FormInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label: string;
  error?: string;
  hint?: string;
  prefix?: ReactNode;
  allowPasswordToggle?: boolean;
}

export function FormInput({
  label,
  error,
  hint,
  prefix,
  allowPasswordToggle = false,
  type = 'text',
  className = '',
  id,
  ...props
}: FormInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const [showPassword, setShowPassword] = useState(false);

  const effectiveType = allowPasswordToggle ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
      >
        {label}
      </label>

      <div
        className={`group flex items-center rounded-xl border bg-[var(--bg-input)] transition-colors ${
          error
            ? 'border-rose-500/70 focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-500/20'
            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]'
        }`}
      >
        {prefix ? (
          <span className="select-none pl-3.5 text-sm text-[var(--text-muted)]">{prefix}</span>
        ) : null}

        <input
          id={inputId}
          type={effectiveType}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`w-full bg-transparent px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
            prefix ? 'pl-1.5' : ''
          } ${className}`}
          {...props}
        />

        {allowPasswordToggle ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="pr-3 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus:outline-none"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        ) : null}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-rose-500">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-[var(--text-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
