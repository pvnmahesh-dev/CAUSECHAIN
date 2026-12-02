'use client';

import React from 'react';
import Link from 'next/link';
import { AlertOctagon, HelpCircle, ArrowRight, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/common/Badge';

export const RiskOverviewCard: React.FC = () => {
  return (
    <section
      aria-label="Contradiction inquest radar"
      className="arcade-well arcade-enter overflow-hidden font-body text-xs"
    >
      <div className="arcade-crt-grille flex items-center justify-between gap-2 p-4 border-b-2 border-rule bg-paper-3">
        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <ShieldAlert className="h-4 w-4 text-crt-r shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-sm font-black text-ink">
              Contradiction inquest radar
            </h3>
            <p className="text-xs text-ink-2 mt-0.5">
              Active conflicts and uncorroborated axioms.
            </p>
          </div>
        </div>
        <Badge variant="crimson" size="sm" className="relative z-10 shrink-0">
          1 action req
        </Badge>
      </div>

      <div className="divide-y divide-rule">
        {/* Contradiction row */}
        <div className="p-4 border-l-4 border-l-crt-r space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-crt-r flex items-center gap-1.5">
              <AlertOctagon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Contradiction: <span className="font-mono">DEC-112</span></span>
            </span>
            <span className="text-xs font-bold text-muted">Critical blast</span>
          </div>
          <p className="text-xs text-ink-2 leading-relaxed">
            MongoDB cursor polling conflicts with historical post-mortem EV-4 (Month-end replication stall under high throughput).
          </p>
          <div className="pt-1 flex justify-end">
            <Link
              href="/decisions?selected=dec-3"
              className="group/lnk text-xs text-accent-2 hover:text-accent font-bold inline-flex items-center gap-1 underline decoration-2 underline-offset-4 [transition:color_var(--dur-fast)_var(--ease-arcade)] focus-visible:outline-2 focus-visible:outline-focus"
            >
              <span>Examine contradiction</span>
              <ArrowRight className="h-3.5 w-3.5 [transition:transform_var(--dur-fast)_var(--ease-arcade)] group-hover/lnk:translate-x-[2px]" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Unverified assumption row */}
        <div className="p-4 border-l-4 border-l-accent space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-accent flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Untested axiom: <span className="font-mono">DEC-108</span></span>
            </span>
            <span className="text-xs font-bold text-muted">SLA dependent</span>
          </div>
          <p className="text-xs text-ink-2 leading-relaxed">
            Assumes edge workers maintain continuous Redis connectivity with &lt; 3s network partition recovery.
          </p>
          <div className="pt-1 flex justify-end">
            <Link
              href="/decisions?selected=dec-2"
              className="group/lnk text-xs text-accent-2 hover:text-accent font-bold inline-flex items-center gap-1 underline decoration-2 underline-offset-4 [transition:color_var(--dur-fast)_var(--ease-arcade)] focus-visible:outline-2 focus-visible:outline-focus"
            >
              <span>Review evidence</span>
              <ArrowRight className="h-3.5 w-3.5 [transition:transform_var(--dur-fast)_var(--ease-arcade)] group-hover/lnk:translate-x-[2px]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
