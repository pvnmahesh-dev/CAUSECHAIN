'use client';

import React from 'react';
import Link from 'next/link';
import { AlertOctagon, HelpCircle, ArrowRight, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/common/Badge';

export const RiskOverviewCard: React.FC = () => {
  return (
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[#273249]/80">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-rose-950/60 border border-rose-800/50 flex items-center justify-center text-rose-400">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-100 tracking-tight">Vulnerability Watch</h3>
            <p className="text-xs text-slate-400 mt-0.5">Active contradictions & untested assumptions.</p>
          </div>
        </div>
        <Badge variant="danger" dot>
          1 Action Req
        </Badge>
      </div>

      <div className="space-y-3">
        {/* Contradiction card */}
        <div className="p-3 rounded-xl bg-[#0D1222] border border-rose-900/50 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-rose-400 flex items-center gap-1.5">
              <AlertOctagon className="h-3.5 w-3.5" />
              Contradiction in DEC-112
            </span>
            <span className="text-[10px] font-mono text-slate-400">High Blast Radius</span>
          </div>
          <p className="text-xs text-slate-300">
            Proposed MongoDB cursor polling conflicts with historical incident post-mortem EV-4 (Month-end replication stall).
          </p>
          <div className="pt-1 flex justify-end">
            <Link
              href="/decisions?selected=dec-3"
              className="text-xs text-rose-300 hover:text-rose-200 font-semibold flex items-center gap-1"
            >
              <span>Examine Contradiction</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Unverified assumptions */}
        <div className="p-3 rounded-xl bg-[#0D1222] border border-amber-900/40 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold text-amber-400 flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5" />
              Unverified Assumption in DEC-108
            </span>
            <span className="text-[10px] font-mono text-slate-400">SLA Dependent</span>
          </div>
          <p className="text-xs text-slate-300">
            Assumes edge workers maintain continuous Redis connectivity with &lt; 3s network partition recovery.
          </p>
          <div className="pt-1 flex justify-end">
            <Link
              href="/decisions?selected=dec-2"
              className="text-xs text-amber-300 hover:text-amber-200 font-semibold flex items-center gap-1"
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

