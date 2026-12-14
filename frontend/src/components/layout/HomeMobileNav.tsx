'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { CausechainBadgeTile } from '@/components/common/CausechainLogo';
import { useAnimatedDisclosure } from '@/lib/motion/useAnimatedDisclosure';

const PRIMARY_NAV_ITEMS = [
  { label: 'Docket', href: '/decisions' },
  { label: 'Evidence', href: '/evidence' },
  { label: 'AI Council', href: '/ai-council' },
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Decisions', href: '/decisions' },
];

export const HomeMobileNav: React.FC = () => {
  const [open, setOpen] = useState(false);
  const drawer = useAnimatedDisclosure(open);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="arcade-motion-icon-btn min-h-[44px] min-w-[44px] flex items-center justify-center -ml-2 text-ink-2 hover:text-ink rounded-none border-2 border-transparent hover:border-rule md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        aria-label="Open primary navigation menu"
        aria-expanded={open}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      {drawer.shouldRender && (
        <div
          className={`fixed inset-0 z-[var(--z-modal)] flex md:hidden ${
            drawer.isClosing ? 'pointer-events-none' : ''
          }`}
        >
          <div
            data-state={drawer.isClosing ? 'closing' : 'open'}
            className="arcade-backdrop fixed inset-0 bg-shade/85"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            data-state={drawer.isClosing ? 'closing' : 'open'}
            className="arcade-drawer-left relative w-full max-w-xs bg-paper-2 border-r-2 border-ink flex flex-col h-full z-10 p-4 overflow-y-auto font-body"
          >
            <div className="flex items-center justify-between pb-3 border-b-2 border-rule">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                aria-label="Go to CAUSECHAIN home"
                className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <CausechainBadgeTile size="sm" shadow={false} />
                <span className="font-display text-ink text-sm">CAUSECHAIN</span>
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="arcade-motion-icon-btn min-h-[44px] min-w-[44px] flex items-center justify-center p-1.5 text-ink-2 hover:text-ink border-2 border-rule bg-paper-3 rounded-none focus-visible:outline-2 focus-visible:outline-focus"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile primary destinations" className="py-3 space-y-1 flex-1">
              {PRIMARY_NAV_ITEMS.map((item) => (
                <Link
                  key={`${item.label}-${item.href}`}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center px-3 py-2.5 min-h-[44px] rounded-none text-sm font-bold border-2 border-transparent text-ink-2 hover:text-ink hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-focus"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="pt-3 border-t-2 border-rule space-y-2.5">
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="arcade-btn-secondary w-full min-h-[44px] text-xs"
              >
                Sign in
              </Link>
              <Link
                href="/dashboard"
                onClick={() => setOpen(false)}
                className="arcade-btn w-full min-h-[44px] text-xs"
              >
                Launch workspace
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

