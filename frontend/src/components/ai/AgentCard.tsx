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
        return <History className="h-5 w-5 text-violet-300" />;
      case 'evidence_analyst':
        return <ShieldCheck className="h-5 w-5 text-cyan-300" />;
      case 'risk_analyst':
        return <AlertTriangle className="h-5 w-5 text-rose-300" />;
      case 'strategist':
        return <Compass className="h-5 w-5 text-emerald-300" />;
      default:
        return <Bot className="h-5 w-5 text-slate-300" />;
    }
  };

  const getStatusBadge = () => {
    if (isAnalyzing) {
      return (
        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-cyan-950/60 border border-cyan-800/80 text-cyan-300 text-[10px] font-mono animate-pulse">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          <span>Analyzing</span>
        </span>
      );
    }
    switch (agent.status) {
      case 'ready':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 text-[10px] font-mono">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>Ready</span>
          </span>
        );
      case 'flagged':
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-950/60 border border-rose-800/60 text-rose-400 text-[10px] font-mono">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            <span>Alerts</span>
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-mono">
            <span>Standby</span>
          </span>
        );
    }
  };

  return (
    <div
      onClick={onSelect}
      className={`rounded-2xl border p-5 transition-all duration-200 cursor-pointer flex flex-col justify-between ${isSelected
          ? 'border-cyan-400 bg-[#141C32] shadow-xl shadow-cyan-950/20'
          : 'border-[#273249] bg-[#11182A] hover:border-slate-500 hover:bg-[#131B30]'
        }`}
    >
      <div className="space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`h-10 w-10 rounded-xl bg-gradient-to-br ${agent.avatarColor} flex items-center justify-center shadow-md`}
            >
              {getIcon()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white tracking-tight">{agent.name}</h4>
                <span className="font-mono text-[10px] text-slate-400">({agent.badge})</span>
              </div>
              <p className="text-xs text-slate-400 font-medium">{agent.title}</p>
            </div>
          </div>
          {getStatusBadge()}
        </div>

        {/* Description */}
        <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">{agent.description}</p>

        {/* Current task */}
        {agent.currentTask && (
          <div className="p-2 rounded-lg bg-[#0D1222] border border-[#273249]/80 text-[11px] font-mono text-cyan-300/90 truncate">
            &gt; {agent.currentTask}
          </div>
        )}
      </div>

      {/* Specialties */}
      <div className="pt-3 border-t border-[#273249]/60 mt-3 flex flex-wrap gap-1">
        {agent.specialty.slice(0, 2).map((spec, idx) => (
          <span
            key={idx}
            className="text-[10px] px-2 py-0.5 rounded bg-slate-800/80 text-slate-300 font-mono"
          >
            {spec}
          </span>
        ))}
      </div>
    </div>
  );
};
