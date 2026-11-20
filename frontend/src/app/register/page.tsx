'use client';

import React, { useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/authContext';
import { User, Lock, Mail, AlertCircle, ArrowRight, ShieldCheck, Loader2, CheckCircle2 } from 'lucide-react';

function RegisterForm() {
  const router = useRouter();
  const { register, error: authError, clearError } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
  const isPasswordLongEnough = Array.from(password.normalize('NFC')).length >= 12;

  return (
    <div className="w-full max-w-md mx-auto p-4 font-mono">
      {/* Brand Header */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 mb-3">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="flex items-center justify-center gap-2 mb-1">
          <h1 className="text-base font-bold tracking-wider text-white uppercase">
            Enroll Reviewer Identity
          </h1>
          <span className="text-[10px] text-amber-400 font-bold border border-amber-500/30 px-1 py-0.2 rounded-[2px] bg-amber-950/20">
            NIST SP 800-63B
          </span>
        </div>
        <p className="text-xs text-slate-400">
          CAUSECHAIN // Join As An Architectural Reviewer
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
              [ FULL LEGAL / ARCHITECT NAME ]
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (activeError) setLocalError(null);
                }}
                placeholder="Dr. Elena Rostova"
                className="w-full pl-9 pr-3.5 py-2 bg-[#0D0F14] border border-[#262F3E] rounded-[2px] text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 font-mono transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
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
                  if (activeError) setLocalError(null);
                }}
                placeholder="architect@causechain.network"
                className="w-full pl-9 pr-3.5 py-2 bg-[#0D0F14] border border-[#262F3E] rounded-[2px] text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 font-mono transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
              [ PASSPHRASE ]
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (activeError) setLocalError(null);
                }}
                placeholder="Minimum 12 characters (passphrases welcome)"
                className="w-full pl-9 pr-3.5 py-2 bg-[#0D0F14] border border-[#262F3E] rounded-[2px] text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-amber-400 font-mono transition-colors"
              />
            </div>
            {/* NIST Helper indicator */}
            <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
              {isPasswordLongEnough ? (
                <span className="text-emerald-400 flex items-center gap-1 font-bold">
                  <CheckCircle2 className="w-3 h-3" /> [ NIST POLICY SATISFIED: 12+ CHARS ]
                </span>
              ) : (
                <span className="text-slate-500">
                  Must be at least 12 characters (NIST SP 800-63B).
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase mb-1">
              [ CONFIRM PASSPHRASE ]
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (activeError) setLocalError(null);
                }}
                placeholder="Repeat passphrase"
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
                <span>COMMITTING IDENTITY...</span>
              </>
            ) : (
              <>
                <span>[ REGISTER AUDIT IDENTITY ]</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-[#262F3E] text-center">
          <p className="text-[11px] text-slate-400">
            Enrolled reviewer?{' '}
            <Link
              href="/login"
              className="text-amber-400 hover:text-amber-300 font-bold underline transition-colors"
            >
              [ AUTHENTICATE TERMINAL ]
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0F14] px-4 py-12 font-mono">
      <Suspense
        fallback={
          <div className="flex items-center justify-center text-slate-500 gap-2 font-mono text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            <span>[ INITIALIZING REGISTRATION ROUTER... ]</span>
          </div>
        }
      >
        <RegisterForm />
      </Suspense>
    </div>
  );
}
