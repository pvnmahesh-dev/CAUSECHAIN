'use client';

import React from 'react';
import Link from 'next/link';
import { Bot, ArrowUpRight, AlertTriangle, ShieldCheck, History, Compass } from 'lucide-react';
import { DEMO_COUNCIL_FINDINGS } from '@/data/mockData';

export const CouncilActivityFeed: React.FC = () => {
  const getAgentIcon = (role: string) => {
    switch (role) {
      case 'historian':
        return <History className="h-3.5 w-3.5 text-blue-400" />;
      case 'evidence_analyst':
        return <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />;
      case 'risk_analyst':
        return <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />;
      default:
        return <Compass className="h-3.5 w-3.5 text-amber-400" />;
    }
  };

  const getSeverityStyle = (severity?: string) => {
    switch (severity) {
      case 'critical':
        return 'border-rose-900/60 bg-rose-950/20 text-rose-300';
      case 'warning':
        return 'border-amber-900/60 bg-amber-950/20 text-amber-300';
      case 'success':
        return 'border-emerald-900/60 bg-emerald-950/20 text-emerald-300';
      default:
        return 'border-[#262F3E] bg-[#161B26] text-slate-300';
    }
  };

  return (
    <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] p-4 shadow-sm font-mono text-xs">
      <div className="flex items-center justify-between pb-3 border-b border-[#262F3E] mb-3">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-[2px] bg-[#161B26] border border-[#262F3E] flex items-center justify-center text-amber-400">
            <Bot className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-100 uppercase tracking-wider">
              AI Decision Council Activity Feed
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">
              Live multi-agent consensus, contradictions &amp; forensic citations.
            </p>
          </div>
        </div>
        <Link
          href="/ai-council"
          className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 font-bold transition-colors"
        >
          <span>Chamber</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="space-y-2.5">
        {DEMO_COUNCIL_FINDINGS.map((finding, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-[3px] border space-y-1.5 transition-colors hover:bg-[#181F2B] ${getSeverityStyle(
              finding.severity
            )}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {getAgentIcon(finding.agentRole)}
                <span className="text-xs font-bold font-mono tracking-wide">{finding.agentName}</span>
              </div>
              <span className="text-[9px] uppercase font-mono px-1.5 py-0.2 rounded-[2px] bg-black/40 border border-white/10 font-bold">
                [{finding.severity || 'info'}]
              </span>
            </div>

            <p className="text-xs font-semibold text-slate-100 font-sans">{finding.headline}</p>

            <p className="text-[11px] text-slate-300/90 leading-relaxed font-sans">{finding.content}</p>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/5 text-[9px] font-mono text-slate-400">
              <span className="text-slate-400">Citations:</span>
              {finding.citations.map((cite, cIdx) => (
                <span key={cIdx} className="px-1 py-0.2 rounded-[2px] bg-[#11151D] text-amber-300 border border-[#262F3E]">
                  {cite}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
