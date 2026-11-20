'use client';

import React from 'react';
import Link from 'next/link';
import { AlertOctagon, HelpCircle, ArrowRight, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/common/Badge';

export const RiskOverviewCard: React.FC = () => {
  return (
    <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 shadow-sm space-y-3 font-mono text-xs">
      <div className="flex items-center justify-between pb-2.5 border-b border-[#262F3E]">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-[2px] bg-rose-950/60 border border-rose-800/50 flex items-center justify-center text-rose-400">
            <ShieldAlert className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
              Contradiction Inquest Radar
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Active conflicts &amp; uncorroborated axioms.</p>
          </div>
        </div>
        <Badge variant="crimson" size="sm" dot>
          1 Action Req
        </Badge>
      </div>

      <div className="space-y-2.5">
        {/* Contradiction card */}
        <div className="p-2.5 rounded-[3px] bg-[#161B26] border border-rose-900/60 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
              <AlertOctagon className="h-3 w-3" />
              Contradiction: DEC-112
            </span>
            <span className="text-[9px] text-slate-400 uppercase">Critical Blast</span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
            MongoDB cursor polling conflicts with historical post-mortem EV-4 (Month-end replication stall under high throughput).
          </p>
          <div className="pt-0.5 flex justify-end">
            <Link
              href="/decisions?selected=dec-3"
              className="text-[10px] text-rose-300 hover:text-rose-200 font-bold flex items-center gap-1 transition-colors"
            >
              <span>Examine Contradiction</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Unverified assumption */}
        <div className="p-2.5 rounded-[3px] bg-[#161B26] border border-amber-900/50 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
              <HelpCircle className="h-3 w-3" />
              Untested Axiom: DEC-108
            </span>
            <span className="text-[9px] text-slate-400 uppercase">SLA Dependent</span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed font-sans">
            Assumes edge workers maintain continuous Redis connectivity with &lt; 3s network partition recovery.
          </p>
          <div className="pt-0.5 flex justify-end">
            <Link
              href="/decisions?selected=dec-2"
              className="text-[10px] text-amber-300 hover:text-amber-200 font-bold flex items-center gap-1 transition-colors"
            >
              <span>Review Evidence</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
