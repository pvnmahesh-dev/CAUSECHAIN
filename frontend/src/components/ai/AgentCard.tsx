'use client';

import React from 'react';
import { AIAgent } from '@/types';
import { Bot, History, ShieldCheck, AlertTriangle, Compass, Loader2 } from 'lucide-react';

interface AgentCardProps {
  agent: AIAgent;
  isSelected?: boolean;
  onSelect?: () => void;
  isAnalyzing?: boolean;
}

export const AgentCard: React.FC<AgentCardProps> = ({
  agent,
  isSelected = false,
  onSelect,
  isAnalyzing = false,
}) => {
  const getIcon = () => {
    switch (agent.id) {
      case 'historian':
        return <History className="h-4 w-4 text-crt-c shrink-0" aria-hidden="true" />;
      case 'evidence_analyst':
        return <ShieldCheck className="h-4 w-4 text-accent-2 shrink-0" aria-hidden="true" />;
      case 'risk_analyst':
        return <AlertTriangle className="h-4 w-4 text-crt-r shrink-0" aria-hidden="true" />;
      case 'strategist':
        return <Compass className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />;
      default:
        return <Bot className="h-4 w-4 text-ink-2 shrink-0" aria-hidden="true" />;
    }
  };

  const getStatusBadge = () => {
    if (isAnalyzing) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-paper border border-accent text-accent text-xs font-bold shrink-0">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          <span>Analyzing</span>
        </span>
      );
    }
    switch (agent.status) {
      case 'ready':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-paper border border-accent-2 text-accent-2 text-xs font-bold shrink-0">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-none bg-accent-2" />
            <span>Ready</span>
          </span>
        );
      case 'flagged':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-paper border border-crt-r text-crt-r text-xs font-bold shrink-0">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-none bg-crt-r" />
            <span>Alerts</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none bg-paper border border-rule text-muted text-xs font-bold shrink-0">
            <span>Standby</span>
          </span>
        );
    }
  };

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className={`arcade-motion-card w-full text-left rounded-card border-2 p-4 flex flex-col justify-between gap-3 font-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
        isSelected
          ? 'border-ink border-t-4 border-t-accent bg-paper-3 shadow-[var(--shadow-card)]'
          : 'border-rule bg-paper-2 hover:border-accent-2 hover:bg-paper-3'
      }`}
    >
      <div className="space-y-2.5 w-full">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              {getIcon()}
              <h2 className="text-sm font-black text-ink">{agent.name}</h2>
            </div>
            <p className="text-xs text-muted mt-0.5 font-bold">{agent.title}</p>
            <p className="text-xs text-accent mt-0.5 font-bold">{agent.badge}</p>
          </div>
          {getStatusBadge()}
        </div>

        {/* Description */}
        <p className="text-xs text-ink-2 leading-relaxed line-clamp-3">
          {agent.description}
        </p>

        {/* Current task */}
        {agent.currentTask && (
          <div className="p-2 rounded-none bg-paper border-l-2 border-accent text-xs text-accent font-bold truncate">
            {agent.currentTask}
          </div>
        )}
      </div>

      {/* Specialties & Score */}
      <div className="pt-2.5 border-t border-rule w-full flex items-center justify-between text-xs num">
        <span className="text-accent-2 font-bold">{agent.confidenceScore}% confidence</span>
        <span className="text-muted font-bold">{agent.findingsCount} findings</span>
      </div>
    </button>
  );
};
