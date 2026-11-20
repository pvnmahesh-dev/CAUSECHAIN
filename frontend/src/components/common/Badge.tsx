import React from 'react';

export type BadgeVariant =
  | 'success'
  | 'warning'
  | 'danger'
  | 'violet'
  | 'cyan'
  | 'neutral'
  | 'outline'
  | 'ochre'
  | 'emerald'
  | 'crimson'
  | 'blueprint';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  className?: string;
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'md',
  className = '',
  dot = false,
}) => {
  const variantStyles: Record<BadgeVariant, string> = {
    success: 'bg-emerald-950/50 text-emerald-300 border-emerald-800/80',
    emerald: 'bg-emerald-950/50 text-emerald-300 border-emerald-800/80',
    warning: 'bg-amber-950/50 text-amber-300 border-amber-800/80',
    ochre: 'bg-amber-950/50 text-amber-300 border-amber-800/80',
    danger: 'bg-rose-950/50 text-rose-300 border-rose-800/80',
    crimson: 'bg-rose-950/50 text-rose-300 border-rose-800/80',
    violet: 'bg-blue-950/50 text-blue-300 border-blue-800/80',
    blueprint: 'bg-blue-950/50 text-blue-300 border-blue-800/80',
    cyan: 'bg-amber-950/50 text-amber-300 border-amber-800/80',
    neutral: 'bg-[#0E1118] text-slate-300 border-[#1E2638]',
    outline: 'bg-transparent text-slate-300 border-[#1E2638]',
  };

  const dotColors: Record<BadgeVariant, string> = {
    success: 'bg-emerald-400',
    emerald: 'bg-emerald-400',
    warning: 'bg-amber-400',
    ochre: 'bg-amber-400',
    danger: 'bg-rose-400',
    crimson: 'bg-rose-400',
    violet: 'bg-blue-400',
    blueprint: 'bg-blue-400',
    cyan: 'bg-amber-400',
    neutral: 'bg-slate-400',
    outline: 'bg-slate-400',
  };

  const sizeStyles = {
    sm: 'text-[9px] px-1.5 py-0.5 font-semibold tracking-wider',
    md: 'text-[11px] px-2 py-0.5 font-semibold tracking-wider',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border uppercase font-mono tracking-wider ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotColors[variant]} shrink-0`} />}
      {children}
    </span>
  );
};
