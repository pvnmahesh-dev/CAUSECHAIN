'use client';

import React from 'react';
import Link from 'next/link';
import { Bot, ArrowUpRight, AlertTriangle, ShieldCheck, History, Compass } from 'lucide-react';
import { DEMO_COUNCIL_FINDINGS } from '@/data/mockData';

export const CouncilActivityFeed: React.FC = () => {
  const getAgentIcon = (role: string) => {
    switch (role) {
      case 'historian':
        return <History className="h-3.5 w-3.5 text-crt-c shrink-0" aria-hidden="true" />;
      case 'evidence_analyst':
        return <ShieldCheck className="h-3.5 w-3.5 text-accent-2 shrink-0" aria-hidden="true" />;
      case 'risk_analyst':
        return <AlertTriangle className="h-3.5 w-3.5 text-crt-r shrink-0" aria-hidden="true" />;
      default:
        return <Compass className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />;
    }
  };

  const getSeverityBorder = (severity?: string) => {
    switch (severity) {
      case 'critical':
        return 'border-l-crt-r';
      case 'warning':
        return 'border-l-accent';
      case 'success':
        return 'border-l-accent-2';
      default:
        return 'border-l-crt-c';
    }
  };

  const getSeverityTag = (severity?: string) => {
    switch (severity) {
      case 'critical':
        return 'text-crt-r border-crt-r';
      case 'warning':
        return 'text-accent border-accent';
      case 'success':
        return 'text-accent-2 border-accent-2';
      default:
        return 'text-crt-c border-crt-c';
    }
  };

  return (
    <section
      aria-label="AI decision council activity feed"
      className="arcade-well overflow-hidden font-body text-xs"
    >
      <div className="arcade-crt-grille flex items-center justify-between gap-2 p-4 border-b-2 border-rule bg-paper-3">
        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <Bot className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-sm font-black text-ink">
              AI decision council feed
            </h3>
            <p className="text-xs text-ink-2 mt-0.5">
              Multi-agent consensus, contradictions, and citations.
            </p>
          </div>
        </div>
        <Link
          href="/ai-council"
          className="relative z-10 flex items-center gap-1 text-xs text-accent-2 hover:text-accent font-bold underline decoration-2 underline-offset-4 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-focus"
        >
          <span>Chamber</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="divide-y divide-rule">
        {DEMO_COUNCIL_FINDINGS.map((finding, idx) => (
          <div
            key={idx}
            className={`p-3.5 border-l-4 space-y-2 hover:bg-paper-3 transition-colors duration-[var(--dur-micro)] ${getSeverityBorder(
              finding.severity
            )}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {getAgentIcon(finding.agentRole)}
                <span className="text-xs font-bold text-ink truncate">{finding.agentName}</span>
              </div>
              <span
                className={`text-xs px-1.5 py-0.5 rounded-none bg-paper border font-bold leading-none shrink-0 ${getSeverityTag(
                  finding.severity
                )}`}
              >
                {finding.severity || 'info'}
              </span>
            </div>

            <p className="text-xs font-bold text-ink leading-snug">{finding.headline}</p>

            <p className="text-xs text-ink-2 leading-relaxed">{finding.content}</p>

            {finding.citations && finding.citations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-rule text-xs">
                <span className="text-muted font-bold">Citations:</span>
                {finding.citations.map((cite, cIdx) => (
                  <span
                    key={cIdx}
                    className="font-mono px-1.5 py-0.5 rounded-none bg-paper text-accent border border-rule"
                  >
                    {cite}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
