'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, GitPullRequestDraft } from 'lucide-react';
import { DEMO_DECISIONS } from '@/data/mockData';
import { Badge } from '@/components/common/Badge';

export const RecentDecisionsTable: React.FC = () => {
  return (
    <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 shadow-sm font-mono text-xs">
      <div className="flex items-center justify-between pb-3 border-b border-[#262F3E] mb-3">
        <div className="flex items-center gap-2">
          <GitPullRequestDraft className="h-4 w-4 text-amber-400" />
          <div>
            <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
              Chronological Causal Docket Stream
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Live chronological feed of architectural records, hypotheses, and peer inquests.
            </p>
          </div>
        </div>
        <Link
          href="/decisions"
          className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 font-bold transition-colors"
        >
          <span>All Records ({DEMO_DECISIONS.length})</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#262F3E] text-slate-400 text-[10px] uppercase tracking-wider bg-[#161B26]">
              <th className="py-2 px-3">Docket Code</th>
              <th className="py-2 px-3">Decision Specification</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Architect</th>
              <th className="py-2 px-3 text-right">Risk Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262F3E]">
            {DEMO_DECISIONS.slice(0, 6).map((dec) => (
              <tr key={dec.id} className="hover:bg-[#181F2B] transition-colors group">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span className="font-bold text-amber-400 bg-amber-950/40 px-1.5 py-0.5 rounded-[2px] border border-amber-800/60">
                    {dec.code}
                  </span>
                </td>
                <td className="py-2.5 px-3 max-w-md">
                  <Link
                    href={`/decisions?selected=${dec.id}`}
                    className="font-semibold text-slate-200 group-hover:text-amber-300 transition-colors block truncate font-sans"
                  >
                    {dec.title}
                  </Link>
                  <span className="text-[10px] text-slate-400 block truncate mt-0.5">
                    {dec.projectName} &bull; {dec.category.toUpperCase()}
                  </span>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <Badge
                    variant={
                      dec.status === 'approved'
                        ? 'emerald'
                        : dec.status === 'contested'
                        ? 'crimson'
                        : 'ochre'
                    }
                    size="sm"
                    dot
                  >
                    {dec.status.replace('-', ' ')}
                  </Badge>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap text-slate-300 text-[11px]">
                  {dec.owner.name}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap text-right">
                  <span
                    className={`font-bold ${
                      dec.riskScore > 50
                        ? 'text-rose-400'
                        : dec.riskScore > 30
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {dec.riskScore}
                  </span>
                  <span className="text-slate-400 text-[10px]">/100</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
