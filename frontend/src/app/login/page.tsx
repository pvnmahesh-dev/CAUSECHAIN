'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/authContext';
import { CausechainBadgeTile } from '@/components/common/CausechainLogo';
import {
  Lock,
  Mail,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/dashboard';
  const queryError = searchParams.get('error');
  const { login, initiateGoogleLogin, error: authError, clearError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Map known OAuth query errors to clear user guidance
  const oAuthErrorNotice = React.useMemo(() => {
    if (!queryError) return null;
    if (queryError === 'OAUTH_ACCOUNT_LINK_REQUIRED') {
      return 'An existing password account is registered with your Google email. Please log in with your credentials below, then link your Google account in Settings.';
    }
    if (queryError === 'OAUTH_IDENTITY_CONFLICT') {
      return 'This Google identity is already linked to another CAUSECHAIN user.';
    }
    if (queryError === 'OAUTH_UNVERIFIED_EMAIL') {
      return 'Your Google email address is unverified. Please verify your email with Google first.';
    }
    if (queryError === 'OAUTH_TRANSACTION_EXPIRED') {
      return 'The Google authentication session timed out. Please try again.';
    }
    if (queryError === 'OAUTH_STATE_MISMATCH' || queryError === 'OAUTH_TRANSACTION_REPLAYED') {
      return 'OAuth state validation failed or the transaction was already used. Please initiate again.';
    }
    if (queryError === 'REAUTHENTICATION_REQUIRED' || queryError === 'AUTHENTICATION_REQUIRED') {
      return 'Please sign in again to complete Google account linking (5-minute freshness window enforced).';
    }
    return `Authentication failed: ${queryError}`;
  }, [queryError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearError();

    if (!email.trim() || !password) {
      setLocalError('Please enter both your email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login(email.trim(), password);
      // Ensure redirect stays within relative application routes (prevent open redirect attacks)
      const safeRedirect =
        redirectUrl.startsWith('/') && !redirectUrl.startsWith('//')
          ? redirectUrl
          : '/dashboard';
      router.push(safeRedirect);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials. Please try again.';
      setLocalError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    clearError();
    setIsGoogleLoading(true);
    try {
      await initiateGoogleLogin(redirectUrl);
    } catch {
      setLocalError('Failed to initiate Google authentication.');
      setIsGoogleLoading(false);
    }
  };

  const activeError = localError || authError || oAuthErrorNotice;

  return (
    <div className="w-full max-w-md mx-auto space-y-5">
      {/* Return & Brand Strip */}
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
          Secure gateway
        </span>
      </div>

      {/* Header Plate */}
      <header className="arcade-well arcade-crt-grille p-5 space-y-2">
        <h1 className="font-display text-3xl text-ink arcade-rgb-split leading-none max-w-none">
          Terminal Access
        </h1>
        <p className="text-sm text-ink-2 max-w-none">
          Cryptographic session authentication for CAUSECHAIN workspaces.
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
            <label htmlFor="login-email" className="block text-sm font-bold text-ink">
              Email address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-3">
                <Mail className="w-4 h-4" aria-hidden="true" />
              </div>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                aria-invalid={Boolean(activeError)}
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
            <label htmlFor="login-password" className="block text-sm font-bold text-ink">
              Access credential / passphrase
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-3">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                aria-invalid={Boolean(activeError)}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (activeError) {
                    setLocalError(null);
                    clearError();
                  }
                }}
                placeholder="Enter your passphrase"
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
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="arcade-btn w-full min-h-[48px] text-sm whitespace-nowrap cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Authenticating session…</span>
              </>
            ) : (
              <>
                <span>Authenticate Terminal</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        {/* Federated OIDC Divider */}
        <div className="relative py-1">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t-2 border-rule" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-paper-2 px-3 font-mono font-bold text-ink-2">
              Or federated identity
            </span>
          </div>
        </div>

        {/* Google OAuth Button */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={isGoogleLoading || isSubmitting}
          className="arcade-btn-secondary w-full min-h-[48px] text-sm whitespace-nowrap cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
        >
          {isGoogleLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-accent" aria-hidden="true" />
              <span>Connecting to Google OIDC…</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.8 0 12s.7 3.3 1.9 5.7l3.7-2.9z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"
                />
              </svg>
              <span>Sign in with Google</span>
            </>
          )}
        </button>

        <div className="pt-4 border-t-2 border-rule text-center">
          <p className="text-xs text-ink-2">
            Unregistered reviewer?{' '}
            <Link
              href="/register"
              className="text-ink font-bold underline decoration-accent-2 hover:text-accent"
            >
              Register audit identity
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-paper px-4 py-10">
      <Suspense
        fallback={
          <div className="flex items-center justify-center text-ink-2 gap-2 font-mono text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Initializing session router...</span>
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
