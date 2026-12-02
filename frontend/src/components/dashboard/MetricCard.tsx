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
  const accentTopBorders: Record<string, string> = {
    violet: 'border-t-crt-c',
    blueprint: 'border-t-crt-c',
    cyan: 'border-t-accent',
    ochre: 'border-t-accent',
    emerald: 'border-t-accent-2',
    amber: 'border-t-accent',
    rose: 'border-t-crt-r',
    crimson: 'border-t-crt-r',
  };

  const figureColors: Record<string, string> = {
    violet: 'text-crt-c',
    blueprint: 'text-crt-c',
    cyan: 'text-accent',
    ochre: 'text-accent',
    emerald: 'text-accent-2',
    amber: 'text-accent',
    rose: 'text-crt-r',
    crimson: 'text-crt-r',
  };

  const iconColors: Record<string, string> = {
    violet: 'text-crt-c',
    blueprint: 'text-crt-c',
    cyan: 'text-accent',
    ochre: 'text-accent',
    emerald: 'text-accent-2',
    amber: 'text-accent',
    rose: 'text-crt-r',
    crimson: 'text-crt-r',
  };

  const changeColors = {
    positive: 'text-accent-2 bg-paper border-accent-2',
    negative: 'text-crt-r bg-paper border-crt-r',
    neutral: 'text-ink-2 bg-paper border-rule',
  };

  const valueText = String(value).trim();
  const isPureNumeric = /^[\d.,%+-]+$/.test(valueText);

  return (
    <div
      className={`arcade-enter rounded-card border-2 border-rule border-t-4 bg-paper-2 p-4 flex flex-col justify-between gap-2.5 font-body ${
        accentTopBorders[accentColor] || 'border-t-accent'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink-2 truncate">
          {title}
        </span>
        <span className={`shrink-0 ${iconColors[accentColor] || 'text-accent'}`} aria-hidden="true">
          {icon}
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span
          className={`num ${
            isPureNumeric
              ? `arcade-figure text-[40px] ${figureColors[accentColor] || 'text-accent'}`
              : `font-body font-black text-2xl sm:text-3xl tracking-[-0.02em] ${
                  figureColors[accentColor] || 'text-ink'
                }`
          }`}
        >
          {value}
        </span>
        {change && (
          <span
            className={`text-xs font-bold px-1.5 py-0.5 rounded-none border leading-none ${changeColors[changeType]}`}
          >
            {change}
          </span>
        )}
      </div>

      {subtitle && (
        <p className="text-xs text-muted truncate">{subtitle}</p>
      )}
    </div>
  );
};
