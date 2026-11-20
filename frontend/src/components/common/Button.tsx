import React from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'cyan'
  | 'ochre'
  | 'emerald'
  | 'blueprint';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'left',
  loading = false,
  className = '',
  disabled,
  ...props
}) => {
  const variantStyles: Record<ButtonVariant, string> = {
    primary:
      'bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold border border-amber-400/80 active:translate-y-px',
    ochre:
      'bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold border border-amber-400/80 active:translate-y-px',
    cyan:
      'bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold border border-amber-400/80 active:translate-y-px',
    emerald:
      'bg-emerald-600 hover:bg-emerald-500 text-white font-medium border border-emerald-500 active:translate-y-px',
    blueprint:
      'bg-blue-600 hover:bg-blue-500 text-white font-medium border border-blue-500 active:translate-y-px',
    secondary:
      'bg-[#161C28] hover:bg-[#1F2738] text-slate-200 border border-[#1E2638] active:translate-y-px',
    outline:
      'bg-transparent hover:bg-[#161C28] text-slate-200 border border-[#1E2638] active:translate-y-px',
    ghost:
      'bg-transparent hover:bg-[#161C28] text-slate-300 hover:text-white',
    danger:
      'bg-rose-700 hover:bg-rose-600 text-white font-medium border border-rose-600 active:translate-y-px',
  };

  const sizeStyles: Record<ButtonSize, string> = {
    sm: 'text-xs px-2.5 py-1.5 rounded-[2px] gap-1.5 font-mono',
    md: 'text-xs px-3.5 py-2 rounded-[2px] gap-2 font-medium',
    lg: 'text-sm px-4 py-2.5 rounded-[2px] gap-2.5 font-medium',
  };

  return (
    <button
      className={`inline-flex items-center justify-center transition-colors duration-100 focus:outline-none focus:ring-1 focus:ring-amber-400/60 disabled:opacity-40 disabled:cursor-not-allowed select-none ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        <>
          {icon && iconPosition === 'left' && <span className="shrink-0">{icon}</span>}
          {children}
          {icon && iconPosition === 'right' && <span className="shrink-0">{icon}</span>}
        </>
      )}
    </button>
  );
};
