'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/authContext';
import { ShieldCheck, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { CausechainBadgeTile } from '@/components/common/CausechainLogo';

function OAuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { restoreSession } = useAuth();
  const [statusMessage, setStatusMessage] = useState(
    'Validating cryptographic OAuth proof...'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function processCallback() {
      const errorParam = searchParams.get('error');
      const successParam = searchParams.get('success');
      const redirectParam = searchParams.get('redirect') || '/dashboard';

      if (errorParam) {
        if (!mounted) return;
        let humanError = 'Google authentication encountered an unexpected error.';
        if (errorParam === 'OAUTH_ACCOUNT_LINK_REQUIRED') {
          humanError =
            'An existing account is already registered with this email address. Please sign in with your credentials and link your Google identity in Settings.';
        } else if (errorParam === 'OAUTH_IDENTITY_CONFLICT') {
          humanError = 'This Google account is already linked to another CAUSECHAIN user.';
        } else if (errorParam === 'OAUTH_UNVERIFIED_EMAIL') {
          humanError = 'Your Google account email has not been verified by Google.';
        } else if (errorParam === 'OAUTH_TRANSACTION_EXPIRED') {
          humanError = 'The authentication session timed out. Please initiate sign-in again.';
        } else if (
          errorParam === 'OAUTH_STATE_MISMATCH' ||
          errorParam === 'OAUTH_TRANSACTION_REPLAYED'
        ) {
          humanError = 'Security verification failed (state mismatch or replayed transaction).';
        }
        setErrorMessage(humanError);
        return;
      }

      if (successParam === 'true') {
        setStatusMessage('Exchanging session tokens via HttpOnly proof...');
        try {
          const success = await restoreSession();
          if (success && mounted) {
            setStatusMessage('Session established. Redirecting...');
            const safeRedirect =
              redirectParam.startsWith('/') && !redirectParam.startsWith('//')
                ? redirectParam
                : '/dashboard';
            router.replace(safeRedirect);
          } else if (mounted) {
            setErrorMessage('Failed to restore active session after identity callback.');
          }
        } catch {
          if (mounted) {
            setErrorMessage('Network or server error during session initialization.');
          }
        }
      } else {
        if (mounted) {
          setErrorMessage('Invalid authentication callback parameters.');
        }
      }
    }

    processCallback();

    return () => {
      mounted = false;
    };
  }, [searchParams, restoreSession, router]);

  return (
    <div className="w-full max-w-md mx-auto space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          aria-label="Go to CAUSECHAIN home"
          className="inline-flex items-center gap-2 font-mono text-xs font-bold text-ink-2 hover:text-accent no-underline"
        >
          <CausechainBadgeTile size="xs" shadow={false} />
          <span>CAUSECHAIN Auth</span>
        </Link>
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-paper-2 border border-ink font-mono text-[11px] font-bold text-accent">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          OIDC S256
        </span>
      </div>

      <header className="arcade-well arcade-crt-grille p-5 space-y-2">
        <h1 className="font-display text-3xl text-ink arcade-rgb-split leading-none max-w-none">
          Identity Gateway
        </h1>
        <p className="text-sm text-ink-2 max-w-none">
          Google OpenID Connect cryptographic verification.
        </p>
      </header>

      <main className="arcade-well arcade-enter p-6 sm:p-7 space-y-5">
        {errorMessage ? (
          <div className="arcade-notice space-y-4">
            <div
              role="alert"
              className="p-3.5 bg-paper-3 border-2 border-crt-r flex items-start gap-2.5 text-crt-r text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>

            <Link
              href="/login"
              className="arcade-btn w-full min-h-[48px] text-sm no-underline"
            >
              <span>Return to Terminal Access</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center py-6 gap-3 text-center"
          >
            <Loader2 className="w-7 h-7 animate-spin text-accent" aria-hidden="true" />
            <p className="text-sm font-bold text-ink">{statusMessage}</p>
            <span className="text-xs font-mono text-ink-2">
              Enforcing single-flight Web Locks and PKCE S256 verifier
            </span>
          </div>
        )}
      </main>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-paper px-4 py-10">
      <Suspense
        fallback={
          <div className="flex items-center justify-center text-ink-2 gap-2 font-mono text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Resolving OAuth dispatcher...</span>
          </div>
        }
      >
        <OAuthCallbackContent />
      </Suspense>
    </div>
  );
}
