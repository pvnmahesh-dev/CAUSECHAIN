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
  glow = false,
}) => {
  return (
    <div
      onClick={onClick}
      className={`rounded-xl border border-[#273249] bg-[#11182A] text-slate-100 p-5 transition-all duration-200 ${
        hoverable ? 'hover:border-slate-600 hover:bg-[#141C32] hover:shadow-xl cursor-pointer' : ''
      } ${
        glow ? 'shadow-lg shadow-violet-950/20 border-violet-900/40' : 'shadow-md shadow-black/40'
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
    <div className={`flex items-start justify-between pb-4 border-b border-[#273249]/60 mb-4 ${className}`}>
      <div className="flex items-center gap-3">
        {icon && (
          <div className="h-9 w-9 rounded-lg bg-[#172036] border border-[#273249] flex items-center justify-center text-cyan-400">
            {icon}
          </div>
        )}
        <div>
          <h3 className="text-base font-semibold text-slate-100 tracking-tight">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

