'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ForensicCommandRibbon } from './ForensicCommandRibbon';
import { GlobalSearchModal } from './GlobalSearchModal';
import { CausechainMark } from '@/components/common/CausechainLogo';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!searchOpen && document.querySelector('[aria-modal="true"]')) return;
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, [searchOpen]);

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col font-body selection:bg-accent selection:text-accent-ink">
      {/* Top-Mounted Command & Docket Ribbon */}
      <ForensicCommandRibbon onOpenSearch={() => setSearchOpen(true)} />

      {/* Main Forensic Working Canvas */}
      <main className="flex-1 w-full max-w-[1520px] mx-auto p-4 sm:p-6 lg:p-7">
        <div key={pathname} className="arcade-enter space-y-6">
          {children}
        </div>
      </main>

      {/* Arcade Docket Footer */}
      <footer className="border-t-2 border-rule bg-paper-2 py-4 px-4 sm:px-6 text-xs text-ink-2 font-body flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            aria-label="Go to CAUSECHAIN home"
            className="inline-flex items-center gap-2 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <CausechainMark className="w-5 h-3.5 shrink-0" />
            <span className="font-display text-sm text-ink">CAUSECHAIN</span>
          </Link>
          <span className="border-l border-rule pl-3 text-accent font-bold">
            The AI Decision Archaeologist
          </span>
          <span className="border-l border-rule pl-3 text-muted">
            Cryptographic Audit Spec v3.4.1
          </span>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4 text-xs font-bold text-ink-2">
          <Link
            href="/dashboard"
            className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Docket Overview
          </Link>
          <Link
            href="/graph"
            className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Causal Lineage
          </Link>
          <Link
            href="/ai-council"
            className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            AI Council Inquest
          </Link>
          <Link
            href="/settings"
            className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            Governance
          </Link>
        </nav>
      </footer>

      {/* Global Forensic Command & Search Palette */}
      <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
};
