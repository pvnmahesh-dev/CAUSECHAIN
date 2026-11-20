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
      className={`rounded-[2px] border border-[#1E2638] bg-[#12161F] text-slate-100 p-4 transition-colors duration-150 shadow-sm ${
        hoverable ? 'hover:border-[#3E4C63] hover:bg-[#161C28] cursor-pointer' : ''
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
    <div className={`flex items-start justify-between pb-3 border-b border-[#1E2638] mb-3.5 ${className}`}>
      <div className="flex items-center gap-2.5">
        {icon && (
          <div className="h-7 w-7 rounded-[2px] bg-[#161C28] border border-[#1E2638] flex items-center justify-center text-amber-400">
            {icon}
          </div>
        )}
        <div>
          <h3 className="text-sm font-semibold text-slate-100 tracking-tight">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
