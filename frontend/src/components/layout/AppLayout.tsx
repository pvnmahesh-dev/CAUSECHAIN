'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ForensicCommandRibbon } from './ForensicCommandRibbon';
import { GlobalSearchModal } from './GlobalSearchModal';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F8FAFC] flex flex-col selection:bg-amber-500 selection:text-slate-950">
      {/* Top-Mounted Command & Docket Ribbon */}
      <ForensicCommandRibbon onOpenSearch={() => setSearchOpen(true)} />

      {/* Main Forensic Working Canvas */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto p-4 sm:p-6 lg:p-7 space-y-6">
        {children}
      </main>

      {/* Forensic Docket Footer */}
      <footer className="border-t border-[#1E2638] bg-[#12161F] py-3.5 px-4 sm:px-6 text-xs text-slate-400 font-mono flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-bold text-slate-300">CAUSECHAIN</span>
          <span className="text-[#3E4C63]">&bull;</span>
          <span className="text-amber-400 font-semibold tracking-wider uppercase text-[11px]">
            The AI Decision Archaeologist
          </span>
          <span className="text-[#3E4C63]">&bull;</span>
          <span className="text-[10px] text-slate-400">
            CRYPTOGRAPHIC AUDIT SPEC v3.4.1
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <Link href="/dashboard" className="hover:text-slate-200 transition-colors">
            Docket Overview
          </Link>
          <span>&bull;</span>
          <Link href="/graph" className="hover:text-slate-200 transition-colors">
            Causal Lineage
          </Link>
          <span>&bull;</span>
          <Link href="/ai-council" className="hover:text-slate-200 transition-colors">
            AI Council Inquest
          </Link>
          <span>&bull;</span>
          <Link href="/settings" className="hover:text-slate-200 transition-colors">
            Governance
          </Link>
        </div>
      </footer>

      {/* Global Forensic Command & Search Palette */}
      <GlobalSearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
};
