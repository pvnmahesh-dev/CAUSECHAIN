import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  hoverable?: boolean;
  glow?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  onClick,
  hoverable = false,
}) => {
  return (
    <div
      onClick={onClick}
      className={`rounded-card border-2 border-rule bg-paper-2 text-ink p-4 [transition:border-color_var(--dur-fast)_var(--ease-arcade),background-color_var(--dur-fast)_var(--ease-arcade),box-shadow_var(--dur-fast)_var(--ease-arcade),transform_var(--dur-fast)_var(--ease-arcade)] ${
        hoverable
          ? 'arcade-motion-card hover:border-accent-2 hover:bg-paper-3 hover:shadow-[var(--shadow-card)] cursor-pointer'
          : 'arcade-enter'
      } ${className}`}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, icon, className = '' }) => {
  return (
    <div className={`flex items-start justify-between pb-3 border-b-2 border-rule mb-3.5 ${className}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <div
            aria-hidden="true"
            className="h-7 w-7 rounded-none bg-paper border-2 border-rule flex items-center justify-center text-accent shrink-0"
          >
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="text-base font-black text-ink tracking-[-0.02em] leading-none font-body">
            {title}
          </h3>
          {subtitle && <p className="text-xs text-muted mt-1 font-body">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
