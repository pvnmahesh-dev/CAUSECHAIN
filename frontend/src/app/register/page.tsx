'use client';

import React, { useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/authContext';
import { CausechainBadgeTile } from '@/components/common/CausechainLogo';
import {
  User,
  Lock,
  Mail,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';

function RegisterForm() {
  const router = useRouter();
  const { register, error: authError, clearError } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!name.trim()) {
      setLocalError('Please enter your full name.');
      return;
    }

    if (!email.trim()) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    // NIST SP 800-63B: 12-character minimum
    const normalizedPassword = password.normalize('NFC');
    if (Array.from(normalizedPassword).length < 12) {
      setLocalError('Password must be at least 12 characters in length (NIST SP 800-63B policy).');
      return;
    }

    if (normalizedPassword !== confirmPassword.normalize('NFC')) {
      setLocalError('Passwords do not match. Please re-enter.');
      return;
    }

    setIsSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
      router.push('/dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed. Please try again.';
      setLocalError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeError = localError || authError;
  const charCount = Array.from(password.normalize('NFC')).length;
  const isPasswordLongEnough = charCount >= 12;

  return (
    <div className="w-full max-w-md mx-auto space-y-5">
      {/* Return & NIST Tag Strip */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          aria-label="Back to CAUSECHAIN home"
          className="inline-flex items-center gap-2 text-xs font-bold text-ink-2 hover:text-accent no-underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <CausechainBadgeTile size="xs" shadow={false} />
          <span>Back to CAUSECHAIN</span>
        </Link>
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-paper-2 border border-ink font-mono text-[11px] font-bold text-accent">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          NIST SP 800-63B
        </span>
      </div>

      {/* Header Plate */}
      <header className="arcade-well arcade-crt-grille p-5 space-y-2">
        <h1 className="font-display text-3xl text-ink arcade-rgb-split leading-none max-w-none">
          Reviewer Enroll
        </h1>
        <p className="text-sm text-ink-2 max-w-none">
          Create a verified CAUSECHAIN architectural reviewer identity.
        </p>
      </header>

      {/* Form Card */}
      <main className="arcade-well arcade-enter p-6 sm:p-7 space-y-5">
        {activeError && (
          <div
            role="alert"
            className="arcade-notice p-3.5 bg-paper-3 border-2 border-crt-r flex items-start gap-2.5 text-crt-r text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1 leading-relaxed">{activeError}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="register-name" className="block text-sm font-bold text-ink">
              Full legal or architect name
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-3">
                <User className="w-4 h-4" aria-hidden="true" />
              </div>
              <input
                id="register-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (activeError) {
                    setLocalError(null);
                    clearError();
                  }
                }}
                placeholder="Dr. Elena Rostova"
                className="arcade-input w-full min-h-[52px] pl-10 pr-3.5 py-3 text-base"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-email" className="block text-sm font-bold text-ink">
              Email address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-3">
                <Mail className="w-4 h-4" aria-hidden="true" />
              </div>
              <input
                id="register-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (activeError) {
                    setLocalError(null);
                    clearError();
                  }
                }}
                placeholder="architect@causechain.network"
                className="arcade-input w-full min-h-[52px] pl-10 pr-3.5 py-3 text-base"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-password" className="block text-sm font-bold text-ink">
              Passphrase
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-3">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                aria-describedby="register-password-policy"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (activeError) {
                    setLocalError(null);
                    clearError();
                  }
                }}
                placeholder="Minimum 12 characters"
                className="arcade-input w-full min-h-[52px] pl-10 pr-12 py-3 text-base"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide passphrase' : 'Show passphrase'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="arcade-motion-icon-btn absolute inset-y-0 right-0 px-3.5 flex items-center text-ink-2 hover:text-ink"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {/* NIST Helper indicator */}
            <div id="register-password-policy" className="min-h-[20px] flex items-center gap-1.5 text-xs">
              {isPasswordLongEnough ? (
                <span className="text-accent-2 flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>NIST policy satisfied: 12+ characters</span>
                </span>
              ) : (
                <span className="text-ink-2 tabular-nums">
                  Must be at least 12 characters (NIST SP 800-63B). Current: {charCount}/12
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="register-confirm" className="block text-sm font-bold text-ink">
              Confirm passphrase
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-3">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <input
                id="register-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (activeError) {
                    setLocalError(null);
                    clearError();
                  }
                }}
                placeholder="Repeat passphrase"
                className="arcade-input w-full min-h-[52px] pl-10 pr-3.5 py-3 text-base"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="arcade-btn w-full min-h-[48px] text-sm whitespace-nowrap cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Committing identity…</span>
              </>
            ) : (
              <>
                <span>Register Audit Identity</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        <div className="pt-4 border-t-2 border-rule text-center">
          <p className="text-xs text-ink-2">
            Enrolled reviewer?{' '}
            <Link
              href="/login"
              className="text-ink font-bold underline decoration-accent-2 hover:text-accent"
            >
              Authenticate terminal
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-paper px-4 py-10">
      <Suspense
        fallback={
          <div className="flex items-center justify-center text-ink-2 gap-2 font-mono text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Initializing registration router...</span>
          </div>
        }
      >
        <RegisterForm />
      </Suspense>
    </div>
  );
}
