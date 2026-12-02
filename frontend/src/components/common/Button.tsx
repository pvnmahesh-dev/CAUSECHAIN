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
      'bg-accent text-accent-ink font-bold border-2 border-ink shadow-[var(--shadow-card)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[7px_7px_0_var(--color-accent-2)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[2px_2px_0_var(--color-accent-2)]',
    ochre:
      'bg-accent text-accent-ink font-bold border-2 border-ink shadow-[var(--shadow-card)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[7px_7px_0_var(--color-accent-2)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[2px_2px_0_var(--color-accent-2)]',
    cyan:
      'bg-accent text-accent-ink font-bold border-2 border-ink shadow-[var(--shadow-card)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[7px_7px_0_var(--color-accent-2)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[2px_2px_0_var(--color-accent-2)]',
    emerald:
      'bg-accent-2 text-accent-ink font-bold border-2 border-ink shadow-[6px_6px_0_var(--color-accent)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[7px_7px_0_var(--color-accent)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[2px_2px_0_var(--color-accent)]',
    blueprint:
      'bg-paper-2 hover:bg-paper-3 text-crt-c font-bold border-2 border-crt-c shadow-[4px_4px_0_var(--color-crt-c)] hover:-translate-x-px hover:-translate-y-px active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-crt-c)]',
    secondary:
      'bg-paper-2 hover:bg-paper-3 text-ink font-bold border-2 border-ink shadow-[var(--shadow-card)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[7px_7px_0_var(--color-accent-2)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[2px_2px_0_var(--color-accent-2)]',
    outline:
      'bg-transparent hover:bg-paper-2 text-ink font-bold border-2 border-ink shadow-[var(--shadow-card)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[7px_7px_0_var(--color-accent-2)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[2px_2px_0_var(--color-accent-2)]',
    ghost:
      'bg-transparent hover:bg-paper-2 text-ink-2 hover:text-ink font-bold border-2 border-transparent hover:border-rule',
    danger:
      'bg-paper-2 hover:bg-crt-r text-crt-r hover:text-accent-ink font-bold border-2 border-crt-r shadow-[4px_4px_0_var(--color-crt-r)] hover:-translate-x-px hover:-translate-y-px active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-crt-r)]',
  };

  const sizeStyles: Record<ButtonSize, string> = {
    sm: 'text-xs px-3 py-1.5 min-h-[32px] rounded-none gap-1.5 font-body',
    md: 'text-sm px-4 py-2 min-h-[38px] rounded-none gap-2 font-body',
    lg: 'text-sm px-5 py-2.5 min-h-[44px] rounded-none gap-2.5 font-body',
  };

  return (
    <button
      className={`group/btn inline-flex items-center justify-center whitespace-nowrap [transition:translate_var(--dur-fast)_var(--ease-press),box-shadow_var(--dur-fast)_var(--ease-press),background-color_var(--dur-fast)_var(--ease-arcade),color_var(--dur-fast)_var(--ease-arcade),border-color_var(--dur-fast)_var(--ease-arcade)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-55 disabled:cursor-not-allowed disabled:translate-none disabled:shadow-none select-none ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        <>
          {icon && iconPosition === 'left' && (
            <span
              className="shrink-0 [transition:transform_var(--dur-fast)_var(--ease-arcade)] group-hover/btn:not-disabled:-translate-x-[1px]"
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
          {children}
          {icon && iconPosition === 'right' && (
            <span
              className="shrink-0 [transition:transform_var(--dur-fast)_var(--ease-arcade)] group-hover/btn:not-disabled:translate-x-[2px]"
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
        </>
      )}
    </button>
  );
};
