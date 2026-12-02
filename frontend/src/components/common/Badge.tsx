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
    success: 'bg-paper-3 text-accent-2 border-accent-2',
    emerald: 'bg-paper-3 text-accent-2 border-accent-2',
    warning: 'bg-paper-3 text-accent border-accent',
    ochre: 'bg-paper-3 text-accent border-accent',
    danger: 'bg-paper-3 text-crt-r border-crt-r',
    crimson: 'bg-paper-3 text-crt-r border-crt-r',
    violet: 'bg-paper-3 text-crt-c border-crt-c',
    blueprint: 'bg-paper-3 text-crt-c border-crt-c',
    cyan: 'bg-paper-3 text-accent border-accent',
    neutral: 'bg-paper-2 text-ink-2 border-rule',
    outline: 'bg-transparent text-ink-2 border-rule',
  };

  const dotColors: Record<BadgeVariant, string> = {
    success: 'bg-accent-2',
    emerald: 'bg-accent-2',
    warning: 'bg-accent',
    ochre: 'bg-accent',
    danger: 'bg-crt-r',
    crimson: 'bg-crt-r',
    violet: 'bg-crt-c',
    blueprint: 'bg-crt-c',
    cyan: 'bg-accent',
    neutral: 'bg-muted',
    outline: 'bg-muted',
  };

  const sizeStyles = {
    sm: 'text-xs px-1.5 py-0.5 font-bold',
    md: 'text-xs px-2 py-0.5 font-bold',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-none border font-body leading-none ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {dot && <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-none ${dotColors[variant]} shrink-0`} />}
      {children}
    </span>
  );
};
