'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/authContext';
import { ShieldCheck, AlertCircle, Loader2, ArrowRight } from 'lucide-react';

function OAuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { restoreSession } = useAuth();
  const [statusMessage, setStatusMessage] = useState('[ VALIDATING CRYPTOGRAPHIC OAUTH PROOF... ]');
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
        } else if (errorParam === 'OAUTH_STATE_MISMATCH' || errorParam === 'OAUTH_TRANSACTION_REPLAYED') {
          humanError = 'Security verification failed (state mismatch or replayed transaction).';
        }
        setErrorMessage(humanError);
        return;
      }

      if (successParam === 'true') {
        setStatusMessage('[ EXCHANGING SESSION TOKENS VIA HTTPONLY PROOF... ]');
        try {
          const success = await restoreSession();
          if (success && mounted) {
            setStatusMessage('[ SESSION ESTABLISHED // REDIRECTING... ]');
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
    <div className="w-full max-w-md mx-auto p-4 font-mono">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 mb-3">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="flex items-center justify-center gap-2 mb-1">
          <h1 className="text-base font-bold tracking-wider text-white uppercase">
            Federated Identity Gateway
          </h1>
          <span className="text-[10px] text-amber-400 font-bold border border-amber-500/30 px-1 py-0.2 rounded-[2px] bg-amber-950/20">
            OIDC S256
          </span>
        </div>
        <p className="text-xs text-slate-400">
          CAUSECHAIN // Google OpenID Connect Verification
        </p>
      </div>

      <div className="bg-[#131720] border border-[#262F3E] rounded-[2px] p-6 space-y-4">
        {errorMessage ? (
          <div className="space-y-4">
            <div className="p-3 rounded-[2px] bg-rose-950/40 border border-rose-900/60 flex items-start gap-2.5 text-rose-300 text-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
              <div className="flex-1 font-mono">{errorMessage}</div>
            </div>

            <Link
              href="/login"
              className="w-full py-2 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-[2px] text-xs transition-colors flex items-center justify-center gap-2 uppercase font-mono"
            >
              <span>[ RETURN TO TERMINAL ACCESS ]</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-6 gap-3 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
            <p className="text-xs text-slate-300 font-mono tracking-wide">{statusMessage}</p>
            <span className="text-[10px] text-slate-500 font-mono">
              Enforcing single-flight Web Locks & PKCE S256 verifier
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0F14] px-4 py-12 font-mono">
      <Suspense
        fallback={
          <div className="flex items-center justify-center text-slate-500 gap-2 font-mono text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            <span>[ RESOLVING OAUTH DISPATCHER... ]</span>
          </div>
        }
      >
        <OAuthCallbackContent />
      </Suspense>
    </div>
  );
}
