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
        className="block text-xs font-medium uppercase tracking-wider text-[#94A0B8]"
      >
        {label}
      </label>

      <div
        className={`group flex items-center rounded-xl border bg-[#090B0F] transition-colors ${
          error
            ? 'border-rose-500/70 focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-500/20'
            : 'border-[#232A3B] hover:border-[#323C54] focus-within:border-[#1D9BF0] focus-within:ring-2 focus-within:ring-[#1D9BF0]/20'
        }`}
      >
        {prefix ? (
          <span className="pl-3.5 text-sm text-[#66728A] select-none">{prefix}</span>
        ) : null}

        <input
          id={inputId}
          type={effectiveType}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F3F5F8] placeholder:text-[#556075] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
            prefix ? 'pl-1.5' : ''
          } ${className}`}
          {...props}
        />

        {allowPasswordToggle ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="pr-3 text-[#66728A] transition-colors hover:text-[#F3F5F8] focus:outline-none"
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        ) : null}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-rose-400">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-[#66728A]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
