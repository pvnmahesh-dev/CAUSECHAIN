'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/authContext';
import { Lock, Mail, AlertCircle, ArrowRight, ShieldCheck, Loader2 } from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || '/dashboard';
  const { login, error: authError, clearError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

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
      const safeRedirect = redirectUrl.startsWith('/') && !redirectUrl.startsWith('//')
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

  const activeError = localError || authError;

  return (
    <div className="w-full max-w-md mx-auto p-4 font-mono">
      {/* Brand Header */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 mb-3">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="flex items-center justify-center gap-2 mb-1">
          <h1 className="text-base font-bold tracking-wider text-white uppercase">
            Forensic Terminal Access
          </h1>
          <span className="text-[10px] text-amber-400 font-bold border border-amber-500/30 px-1 py-0.2 rounded-[2px] bg-amber-950/20">
            SECURE GATEWAY
          </span>
        </div>
        <p className="text-xs text-slate-400">
          CAUSECHAIN // Cryptographic Session Authentication
        </p>
      </div>

      {/* Form Card */}
      <div className="bg-[#131720] border border-[#262F3E] rounded-[2px] p-6 space-y-4">
        {activeError && (
          <div className="p-3 rounded-[2px] bg-rose-950/40 border border-rose-900/60 flex items-start gap-2.5 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
            <div className="flex-1 font-mono">{activeError}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1.5">
              [ EMAIL ADDRESS ]
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Mail className="w-4 h-4" />
              </div>
              <input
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
                className="w-full pl-9 pr-3.5 py-2 bg-[#0D0F14] border border-[#262F3E] rounded-[2px] text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 font-mono transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1.5">
              [ ACCESS CREDENTIAL / PASSPHRASE ]
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (activeError) {
                    setLocalError(null);
                    clearError();
                  }
                }}
                placeholder="••••••••••••"
                className="w-full pl-9 pr-3.5 py-2 bg-[#0D0F14] border border-[#262F3E] rounded-[2px] text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 font-mono transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-4 py-2 px-4 bg-amber-500 hover:bg-amber-400 disabled:bg-[#161B26] disabled:text-slate-500 text-slate-950 font-bold rounded-[2px] text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed uppercase"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
                <span>AUTHENTICATING SESSION...</span>
              </>
            ) : (
              <>
                <span>[ AUTHENTICATE TERMINAL ]</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-[#262F3E] text-center">
          <p className="text-[11px] text-slate-400">
            Unregistered reviewer?{' '}
            <Link
              href="/register"
              className="text-amber-400 hover:text-amber-300 font-bold underline transition-colors"
            >
              [ REGISTER AUDIT IDENTITY ]
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0F14] px-4 py-12 font-mono">
      <Suspense
        fallback={
          <div className="flex items-center justify-center text-slate-500 gap-2 font-mono text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            <span>[ INITIALIZING SESSION ROUTER... ]</span>
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
