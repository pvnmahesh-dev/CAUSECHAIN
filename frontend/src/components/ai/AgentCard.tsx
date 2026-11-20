'use client';

import React from 'react';
import { AIAgent } from '@/types';
import { Bot, History, ShieldCheck, AlertTriangle, Compass } from 'lucide-react';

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
        return <History className="h-4 w-4 text-blue-400" />;
      case 'evidence_analyst':
        return <ShieldCheck className="h-4 w-4 text-emerald-400" />;
      case 'risk_analyst':
        return <AlertTriangle className="h-4 w-4 text-rose-400" />;
      case 'strategist':
        return <Compass className="h-4 w-4 text-amber-400" />;
      default:
        return <Bot className="h-4 w-4 text-slate-300" />;
    }
  };

  const getStatusBadge = () => {
    if (isAnalyzing) {
      return (
        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-amber-950/60 border border-amber-800/80 text-amber-300 text-[10px] font-mono animate-pulse font-bold">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          <span>ANALYZING</span>
        </span>
      );
    }
    switch (agent.status) {
      case 'ready':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 text-[10px] font-mono font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>READY</span>
          </span>
        );
      case 'flagged':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-rose-950/60 border border-rose-800/60 text-rose-400 text-[10px] font-mono font-bold">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            <span>ALERTS</span>
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-400 text-[10px] font-mono font-bold">
            <span>STANDBY</span>
          </span>
        );
    }
  };

  return (
    <div
      onClick={onSelect}
      className={`rounded-[4px] border p-4 transition-colors cursor-pointer flex flex-col justify-between font-mono ${
        isSelected
          ? 'border-amber-400 bg-[#181F2B] shadow-sm'
          : 'border-[#262F3E] bg-[#131720] hover:border-[#3E4C63] hover:bg-[#161B26]'
      }`}
    >
      <div className="space-y-2.5">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-[2px] bg-[#161B26] border border-[#262F3E] flex items-center justify-center shrink-0">
              {getIcon()}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="text-xs font-bold text-white font-sans">{agent.name}</h4>
                <span className="text-[10px] text-amber-400 font-mono font-bold">
                  [{agent.badge}]
                </span>
              </div>
              <p className="text-[10px] text-slate-400">{agent.title}</p>
            </div>
          </div>
          {getStatusBadge()}
        </div>

        {/* Description */}
        <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">
          {agent.description}
        </p>

        {/* Current task */}
        {agent.currentTask && (
          <div className="p-1.5 rounded-[2px] bg-[#11151D] border border-[#262F3E] text-[10px] text-amber-300 truncate">
            &gt; {agent.currentTask}
          </div>
        )}
      </div>

      {/* Specialties & Score */}
      <div className="pt-2.5 border-t border-[#262F3E] mt-2.5 flex items-center justify-between text-[10px] text-slate-400">
        <span className="text-emerald-400 font-bold">{agent.confidenceScore}% Confidence</span>
        <span>{agent.findingsCount} Findings Logged</span>
      </div>
    </div>
  );
};
