'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import { PeaPodBrandBadge } from './PeaPodBrandBadge';
import { validateLoginForm, validateSignUpForm } from '@/lib/domain';

interface LoginViewProps {
  onLogin: (email: string, password: string) => Promise<void>;
  onSwitchToSignUp: () => void;
}

export function LoginView({ onLogin, onSwitchToSignUp }: LoginViewProps) {
  const [email, setEmail] = useState('mina@peapod.app');
  const [password, setPassword] = useState('peapod2026');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateLoginForm(email, password);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(email, password);
    } catch {
      setError('Unable to sign in right now. Please try again.');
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
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@peapod.app"
                autoComplete="email"
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2.5 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                PASSWORD
              </span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2.5 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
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
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      await onSignUp({ fullName, jobTitle, email, password });
    } catch {
      setError('Unable to create account right now. Please try again.');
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
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Mina Takahashi"
                autoComplete="name"
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                JOB TITLE
              </span>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Engineering Manager"
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                EMAIL
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@peapod.app"
                autoComplete="email"
                required
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                  PASSWORD
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  required
                  className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px]">
                  CONFIRM PASSWORD
                </span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  required
                  className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:bg-sunny-yellow-tint"
                />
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
