import React from 'react';

interface CausechainMarkProps {
  className?: string;
  title?: string;
}

/**
 * Interlocking CC causal chain-mark vector symbol.
 * Left C: Ember orange (cause); Right C: Acid yellow (consequence); Center link bar: causal custody.
 */
export const CausechainMark: React.FC<CausechainMarkProps> = ({
  className = 'w-6 h-4 shrink-0',
  title,
}) => {
  const isDecorative = !title;

  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden={isDecorative ? true : undefined}
      role={isDecorative ? undefined : 'img'}
      aria-label={title}
    >
      {title && <title>{title}</title>}
      <path
        d="M 29.5 7.5 H 18.5 A 12.5 12.5 0 0 0 18.5 32.5 H 29.5"
        stroke="var(--color-accent, #f85200)"
        strokeWidth="5.75"
        strokeLinecap="butt"
      />
      <path
        d="M 34.5 7.5 H 45.5 A 12.5 12.5 0 0 1 45.5 32.5 H 34.5"
        stroke="var(--color-accent-2, #d5e51b)"
        strokeWidth="5.75"
        strokeLinecap="butt"
      />
      <rect
        x="22"
        y="17.25"
        width="20"
        height="5.5"
        fill="var(--color-ink, #f2ecf5)"
      />
    </svg>
  );
};

interface CausechainBadgeTileProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  shadow?: boolean;
  hoverLift?: boolean;
  className?: string;
}

const TILE_SIZES: Record<NonNullable<CausechainBadgeTileProps['size']>, { box: string; mark: string }> = {
  xs: { box: 'h-6 w-6', mark: 'w-[17px] h-[11px]' },
  sm: { box: 'h-7 w-7', mark: 'w-5 h-[13px]' },
  md: { box: 'h-8 w-8', mark: 'w-[22px] h-[14px]' },
  lg: { box: 'h-9 w-9', mark: 'w-[25px] h-[16px]' },
};

/**
 * Framed Arcade square emblem housing the CAUSECHAIN chain-mark vector.
 */
export const CausechainBadgeTile: React.FC<CausechainBadgeTileProps> = ({
  size = 'md',
  shadow = true,
  hoverLift = false,
  className = '',
}) => {
  const dims = TILE_SIZES[size];

  return (
    <span
      aria-hidden="true"
      className={`${dims.box} rounded-none bg-paper border-2 border-ink shrink-0 flex items-center justify-center ${
        shadow ? 'shadow-[3px_3px_0_var(--color-accent-2)]' : ''
      } ${
        hoverLift
          ? 'group-hover:-translate-x-px group-hover:-translate-y-px [transition:transform_var(--dur-micro)_var(--ease-press)]'
          : ''
      } ${className}`}
    >
      <CausechainMark className={dims.mark} />
    </span>
  );
};
