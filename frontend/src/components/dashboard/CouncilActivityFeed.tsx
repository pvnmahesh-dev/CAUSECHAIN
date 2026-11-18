'use client';

import React from 'react';
import Link from 'next/link';
import { Bot, ArrowUpRight, AlertTriangle, ShieldCheck, History, Compass } from 'lucide-react';
import { DEMO_COUNCIL_FINDINGS } from '@/data/mockData';

export const CouncilActivityFeed: React.FC = () => {
  const getAgentIcon = (role: string) => {
    switch (role) {
      case 'historian':
        return <History className="h-4 w-4 text-violet-400" />;
      case 'evidence_analyst':
        return <ShieldCheck className="h-4 w-4 text-cyan-400" />;
      case 'risk_analyst':
        return <AlertTriangle className="h-4 w-4 text-rose-400" />;
      default:
        return <Compass className="h-4 w-4 text-emerald-400" />;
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
        return 'border-[#273249] bg-[#0D1222] text-slate-300';
    }
  };

  return (
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40">
      <div className="flex items-center justify-between pb-4 border-b border-[#273249]/80 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-violet-950/70 border border-violet-700/50 flex items-center justify-center text-violet-300">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-100 tracking-tight">
              AI Decision Council Activity
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Live multi-agent consensus, contradictions & forensic citations.
            </p>
          </div>
        </div>
        <Link
          href="/ai-council"
          className="flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 font-semibold transition-colors"
        >
          <span>Council Chamber</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="space-y-3">
        {DEMO_COUNCIL_FINDINGS.map((finding, idx) => (
          <div
            key={idx}
            className={`p-3.5 rounded-xl border space-y-2 transition-all hover:bg-[#141C32] ${getSeverityStyle(
              finding.severity
            )}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {getAgentIcon(finding.agentRole)}
                <span className="text-xs font-bold font-mono tracking-wide">{finding.agentName}</span>
              </div>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-black/40 border border-white/10">
                {finding.severity || 'info'}
              </span>
            </div>

            <p className="text-xs font-semibold text-slate-100">{finding.headline}</p>

            <p className="text-[11px] text-slate-300/90 leading-relaxed">{finding.content}</p>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/5 text-[10px] font-mono text-slate-400">
              <span className="text-slate-400">Citations:</span>
              {finding.citations.map((cite, cIdx) => (
                <span key={cIdx} className="px-1.5 py-0.5 rounded bg-[#172036] text-cyan-300 border border-[#273249]">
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

