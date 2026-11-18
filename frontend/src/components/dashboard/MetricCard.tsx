import React from 'react';

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: 'positive' | 'negative' | 'neutral';
  subtitle?: string;
  icon: React.ReactNode;
  accentColor?: 'violet' | 'cyan' | 'emerald' | 'amber' | 'rose';
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  change,
  changeType = 'positive',
  subtitle,
  icon,
  accentColor = 'violet',
}) => {
  const accentBorders = {
    violet: 'border-l-violet-500',
    cyan: 'border-l-cyan-400',
    emerald: 'border-l-emerald-400',
    amber: 'border-l-amber-400',
    rose: 'border-l-rose-500',
  };

  const iconBgs = {
    violet: 'bg-violet-950/60 text-violet-400 border-violet-800/40',
    cyan: 'bg-cyan-950/60 text-cyan-400 border-cyan-800/40',
    emerald: 'bg-emerald-950/60 text-emerald-400 border-emerald-800/40',
    amber: 'bg-amber-950/60 text-amber-400 border-amber-800/40',
    rose: 'bg-rose-950/60 text-rose-400 border-rose-800/40',
  };

  const changeColors = {
    positive: 'text-emerald-400 bg-emerald-950/40 border-emerald-800/40',
    negative: 'text-rose-400 bg-rose-950/40 border-rose-800/40',
    neutral: 'text-slate-400 bg-slate-800 border-slate-700',
  };

  return (
    <div
      className={`rounded-2xl border border-[#273249] bg-[#11182A] p-5 shadow-lg shadow-black/40 border-l-4 ${accentBorders[accentColor]} transition-transform duration-150 hover:-translate-y-0.5`}
    >
      <div className="flex items-start justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase font-mono">
          {title}
        </span>
        <div
          className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 ${iconBgs[accentColor]}`}
        >
          {icon}
        </div>
      </div>

      <div className="mt-3 flex items-baseline gap-2.5">
        <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white font-mono">
          {value}
        </span>
        {change && (
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-medium ${changeColors[changeType]}`}
          >
            {change}
          </span>
        )}
      </div>

      {subtitle && <p className="text-xs text-slate-400 mt-2">{subtitle}</p>}
    </div>
  );
};

