'use client';

import React from 'react';

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: 'positive' | 'negative' | 'neutral';
  subtitle?: string;
  icon: React.ReactNode;
  accentColor?: 'violet' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'ochre' | 'crimson' | 'blueprint';
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  change,
  changeType = 'positive',
  subtitle,
  icon,
  accentColor = 'ochre',
}) => {
  const accentBorders: Record<string, string> = {
    violet: 'border-l-blue-500',
    blueprint: 'border-l-blue-500',
    cyan: 'border-l-amber-400',
    ochre: 'border-l-amber-400',
    emerald: 'border-l-emerald-400',
    amber: 'border-l-amber-400',
    rose: 'border-l-rose-500',
    crimson: 'border-l-rose-500',
  };

  const iconBgs: Record<string, string> = {
    violet: 'bg-[#181E29] text-blue-400 border-[#2B3547]',
    blueprint: 'bg-[#181E29] text-blue-400 border-[#2B3547]',
    cyan: 'bg-[#181E29] text-amber-400 border-[#2B3547]',
    ochre: 'bg-[#181E29] text-amber-400 border-[#2B3547]',
    emerald: 'bg-[#181E29] text-emerald-400 border-[#2B3547]',
    amber: 'bg-[#181E29] text-amber-400 border-[#2B3547]',
    rose: 'bg-[#181E29] text-rose-400 border-[#2B3547]',
    crimson: 'bg-[#181E29] text-rose-400 border-[#2B3547]',
  };

  const changeColors = {
    positive: 'text-emerald-400 bg-emerald-950/40 border-emerald-800/40',
    negative: 'text-rose-400 bg-rose-950/40 border-rose-800/40',
    neutral: 'text-slate-400 bg-[#161B26] border-[#262F3E]',
  };

  return (
    <div
      className={`rounded-[2px] border border-[#1E2638] bg-[#12161F] p-3 shadow-sm border-l-2 ${
        accentBorders[accentColor] || 'border-l-amber-400'
      } font-mono`}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
          {title}
        </span>
        <div
          className={`h-6 w-6 rounded-[2px] border flex items-center justify-center shrink-0 ${
            iconBgs[accentColor] || 'text-amber-400'
          }`}
        >
          {icon}
        </div>
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-xl sm:text-2xl font-bold tracking-tight text-white font-mono">
          {value}
        </span>
        {change && (
          <span
            className={`text-[9px] font-bold px-1 py-0.2 rounded-[2px] border uppercase ${changeColors[changeType]}`}
          >
            {change}
          </span>
        )}
      </div>

      {subtitle && (
        <p className="mt-1 text-[10px] text-slate-400 truncate font-mono">{subtitle}</p>
      )}
    </div>
  );
};
