'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import { PeaPodBrandBadge } from './PeaPodBrandBadge';
import { validateLoginForm, validateSignUpForm } from '@/lib/domain';
import {
  extractErrorMessage,
  extractFieldErrors,
  extractNonFieldError,
} from '@/lib/api/errorUtils';

interface LoginViewProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onSwitchToSignUp: () => void;
}

export function LoginView({ onLogin, onSwitchToSignUp }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const validationError = validateLoginForm(email, password);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(email, password);
    } catch (err) {
      const nonField = extractNonFieldError(err);
      const fields = extractFieldErrors(err);
      setFieldErrors(fields);
      if (nonField) {
        setError(nonField);
      } else if (Object.keys(fields).length === 0) {
        setError(extractErrorMessage(err));
      } else {
        setError(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas-cream text-on-surface flex items-center justify-center p-6 sm:p-8">
      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
        className="w-full max-w-md flex flex-col items-center gap-6"
      >
        <PeaPodBrandBadge size="auth" />

        <section
          aria-labelledby="login-heading"
          className="nb-shadow w-full bg-surface-white border-[4px] border-ink-black rounded-md overflow-hidden"
        >
          <header className="bg-sunny-yellow border-b-[3px] border-ink-black px-6 py-5">
            <h1
              id="login-heading"
              className="font-headline text-[28px] leading-[34px] font-bold uppercase tracking-tight"
            >
              WELCOME BACK
            </h1>
            <p className="font-body text-[14px] leading-[21px] text-on-surface mt-1">
              Sign in to jump back into your project pods.
            </p>
          </header>

          <form onSubmit={handleSubmit} noValidate className="p-6 flex flex-col gap-4">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 bg-error-red/20 border-[3px] border-ink-black rounded px-3.5 py-2.5 text-[13px] font-semibold text-ink-black"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                EMAIL
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email?.length) {
                    setFieldErrors((prev) => ({ ...prev, email: [] }));
                  }
                }}
                placeholder="you@peapod.app"
                autoComplete="email"
                aria-invalid={Boolean(fieldErrors.email?.length)}
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2.5 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
              {fieldErrors.email?.[0] && (
                <span
                  role="alert"
                  className="bg-error-red/20 border-2 border-ink-black rounded px-2.5 py-1 text-[12px] font-semibold text-ink-black"
                >
                  {fieldErrors.email[0]}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                PASSWORD
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password?.length) {
                    setFieldErrors((prev) => ({ ...prev, password: [] }));
                  }
                }}
                placeholder="Enter your password"
                autoComplete="current-password"
                aria-invalid={Boolean(fieldErrors.password?.length)}
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2.5 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
              {fieldErrors.password?.[0] && (
                <span
                  role="alert"
                  className="bg-error-red/20 border-2 border-ink-black rounded px-2.5 py-1 text-[12px] font-semibold text-ink-black"
                >
                  {fieldErrors.password[0]}
                </span>
              )}
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="nb-btn nb-shadow-sm mt-2 w-full bg-electric-orange border-[3px] border-ink-black rounded px-5 py-3 font-label text-[13px] leading-[18px] font-bold uppercase tracking-[0.5px] cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'SIGNING IN...' : 'LOG IN'}
            </button>
          </form>

          <footer className="bg-canvas-cream border-t-[3px] border-ink-black px-6 py-4 text-center">
            <p className="font-body text-[14px] text-on-surface">
              New to PeaPod?{' '}
              <button
                type="button"
                onClick={onSwitchToSignUp}
                className="font-label text-[13px] font-bold uppercase underline decoration-2 underline-offset-4 ml-1 cursor-pointer hover:text-muted-ink"
              >
                SIGN UP
              </button>
            </p>
          </footer>
        </section>
      </motion.main>
    </div>
  );
}

interface SignUpViewProps {
  onSignUp: (payload: {
    fullName: string;
    jobTitle: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<void>;
  onSwitchToLogin: () => void;
}

export function SignUpView({ onSignUp, onSwitchToLogin }: SignUpViewProps) {
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    const validationError = validateSignUpForm({
      fullName,
      jobTitle,
      email,
      password,
      confirmPassword,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSignUp({ fullName, jobTitle, email, password, confirmPassword });
    } catch (err) {
      const nonField = extractNonFieldError(err);
      const fields = extractFieldErrors(err);
      setFieldErrors(fields);
      if (nonField) {
        setError(nonField);
      } else if (Object.keys(fields).length === 0) {
        setError(extractErrorMessage(err));
      } else {
        setError(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas-cream text-on-surface flex items-center justify-center p-6 sm:p-8">
      <motion.main
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
        className="w-full max-w-md flex flex-col items-center gap-6"
      >
        <PeaPodBrandBadge size="auth" />

        <section
          aria-labelledby="signup-heading"
          className="nb-shadow w-full bg-surface-white border-[4px] border-ink-black rounded-md overflow-hidden"
        >
          <header className="bg-hot-pink border-b-[3px] border-ink-black px-6 py-5">
            <h1
              id="signup-heading"
              className="font-headline text-[28px] leading-[34px] font-bold uppercase tracking-tight"
            >
              JOIN THE POD
            </h1>
            <p className="font-body text-[14px] leading-[21px] text-on-surface mt-1">
              Create your PeaPod account to start shipping with your crew.
            </p>
          </header>

          <form onSubmit={handleSubmit} noValidate className="p-6 flex flex-col gap-4">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 bg-error-red/20 border-[3px] border-ink-black rounded px-3.5 py-2.5 text-[13px] font-semibold text-ink-black"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                FULL NAME
              </span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.full_name?.length) {
                    setFieldErrors((prev) => ({ ...prev, full_name: [] }));
                  }
                }}
                placeholder="Mina Takahashi"
                autoComplete="name"
                aria-invalid={Boolean(fieldErrors.full_name?.length)}
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
              {fieldErrors.full_name?.[0] && (
                <span
                  role="alert"
                  className="bg-error-red/20 border-2 border-ink-black rounded px-2.5 py-1 text-[12px] font-semibold text-ink-black"
                >
                  {fieldErrors.full_name[0]}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                JOB TITLE
              </span>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => {
                  setJobTitle(e.target.value);
                  if (fieldErrors.job_title?.length) {
                    setFieldErrors((prev) => ({ ...prev, job_title: [] }));
                  }
                }}
                placeholder="Engineering Manager"
                aria-invalid={Boolean(fieldErrors.job_title?.length)}
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
              {fieldErrors.job_title?.[0] && (
                <span
                  role="alert"
                  className="bg-error-red/20 border-2 border-ink-black rounded px-2.5 py-1 text-[12px] font-semibold text-ink-black"
                >
                  {fieldErrors.job_title[0]}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                EMAIL
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email?.length) {
                    setFieldErrors((prev) => ({ ...prev, email: [] }));
                  }
                }}
                placeholder="you@peapod.app"
                autoComplete="email"
                aria-invalid={Boolean(fieldErrors.email?.length)}
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
              {fieldErrors.email?.[0] && (
                <span
                  role="alert"
                  className="bg-error-red/20 border-2 border-ink-black rounded px-2.5 py-1 text-[12px] font-semibold text-ink-black"
                >
                  {fieldErrors.email[0]}
                </span>
              )}
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                  PASSWORD
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password?.length) {
                      setFieldErrors((prev) => ({ ...prev, password: [] }));
                    }
                  }}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  aria-invalid={Boolean(fieldErrors.password?.length)}
                  required
                  className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
                />
                {fieldErrors.password?.[0] && (
                  <span
                    role="alert"
                    className="bg-error-red/20 border-2 border-ink-black rounded px-2.5 py-1 text-[12px] font-semibold text-ink-black"
                  >
                    {fieldErrors.password[0]}
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                  CONFIRM PASSWORD
                </span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (fieldErrors.confirm_password?.length) {
                      setFieldErrors((prev) => ({ ...prev, confirm_password: [] }));
                    }
                  }}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  aria-invalid={Boolean(fieldErrors.confirm_password?.length)}
                  required
                  className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
                />
                {fieldErrors.confirm_password?.[0] && (
                  <span
                    role="alert"
                    className="bg-error-red/20 border-2 border-ink-black rounded px-2.5 py-1 text-[12px] font-semibold text-ink-black"
                  >
                    {fieldErrors.confirm_password[0]}
                  </span>
                )}
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="nb-btn nb-shadow-sm mt-2 w-full bg-retro-teal border-[3px] border-ink-black rounded px-5 py-3 font-label text-[13px] leading-[18px] font-bold uppercase tracking-[0.5px] cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'CREATING...' : 'CREATE ACCOUNT'}
            </button>
          </form>

          <footer className="bg-canvas-cream border-t-[3px] border-ink-black px-6 py-4 text-center">
            <p className="font-body text-[14px] text-on-surface">
              Already have an account?{' '}
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="font-label text-[13px] font-bold uppercase underline decoration-2 underline-offset-4 ml-1 cursor-pointer hover:text-muted-ink"
              >
                LOG IN
              </button>
            </p>
          </footer>
        </section>
      </motion.main>
    </div>
  );
}
