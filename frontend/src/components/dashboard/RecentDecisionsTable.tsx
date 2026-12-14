'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, GitPullRequestDraft } from 'lucide-react';
import { DEMO_DECISIONS } from '@/data/mockData';
import { Badge } from '@/components/common/Badge';

export const RecentDecisionsTable: React.FC = () => {
  return (
    <section
      aria-label="Chronological causal docket stream"
      className="arcade-well arcade-enter overflow-hidden font-body text-xs"
    >
      <div className="arcade-crt-grille flex items-center justify-between gap-3 p-4 border-b-2 border-rule bg-paper-3">
        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <GitPullRequestDraft className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-sm font-black text-ink">
              Chronological causal docket stream
            </h3>
            <p className="text-xs text-ink-2 mt-0.5">
              Recent architectural records, hypotheses, and peer inquests.
            </p>
          </div>
        </div>
        <Link
          href="/decisions"
          className="group/lnk relative z-10 flex items-center gap-1 text-xs text-accent-2 hover:text-accent font-bold underline decoration-2 underline-offset-4 whitespace-nowrap shrink-0 [transition:color_var(--dur-fast)_var(--ease-arcade)] focus-visible:outline-2 focus-visible:outline-focus"
        >
          <span>All records ({DEMO_DECISIONS.length})</span>
          <ArrowUpRight className="h-3.5 w-3.5 [transition:transform_var(--dur-fast)_var(--ease-arcade)] group-hover/lnk:translate-x-[1px] group-hover/lnk:-translate-y-[1px]" aria-hidden="true" />
        </Link>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b-2 border-rule text-ink-2 text-xs font-bold bg-paper">
              <th className="py-2.5 px-2.5 xl:px-3.5 whitespace-nowrap">Docket code</th>
              <th className="py-2.5 px-2.5 xl:px-3.5 whitespace-nowrap">Decision specification</th>
              <th className="py-2.5 px-2.5 xl:px-3.5 whitespace-nowrap">Status</th>
              <th className="py-2.5 px-2.5 xl:px-3.5 whitespace-nowrap">Architect</th>
              <th className="py-2.5 px-2.5 xl:px-3.5 text-right whitespace-nowrap">Risk score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {DEMO_DECISIONS.slice(0, 6).map((dec) => (
              <tr key={dec.id} className="arcade-cursor-row group">
                <td className="py-3 px-2.5 xl:px-3.5 whitespace-nowrap">
                  <span className="font-mono font-bold text-accent group-hover:text-accent-2 bg-paper px-1.5 py-0.5 rounded-none border border-accent">
                    {dec.code}
                  </span>
                </td>
                <td className="py-3 px-2.5 xl:px-3.5 max-w-[180px] sm:max-w-[230px] lg:max-w-md min-w-[150px]">
                  <Link
                    href={`/decisions?selected=${dec.id}`}
                    className="font-bold text-ink group-hover:text-accent-ink block truncate focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    {dec.title}
                  </Link>
                  <div className="flex items-center gap-2 text-xs text-muted group-hover:text-accent-ink/80 mt-0.5 truncate">
                    <span className="truncate">{dec.projectName}</span>
                    <span className="border-l border-rule group-hover:border-accent-ink/40 pl-2 shrink-0">
                      {dec.category}
                    </span>
                  </div>
                </td>
                <td className="py-3 px-2.5 xl:px-3.5 whitespace-nowrap">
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
                <td className="py-3 px-2.5 xl:px-3.5 whitespace-nowrap text-ink-2 group-hover:text-accent-ink text-xs font-bold">
                  {dec.owner.name}
                </td>
                <td className="py-3 px-2.5 xl:px-3.5 whitespace-nowrap text-right num">
                  <span
                    className={`font-bold group-hover:text-accent-ink ${
                      dec.riskScore > 50
                        ? 'text-crt-r'
                        : dec.riskScore > 30
                        ? 'text-accent'
                        : 'text-accent-2'
                    }`}
                  >
                    {dec.riskScore}
                  </span>
                  <span className="text-muted group-hover:text-accent-ink/80 text-xs">/100</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
