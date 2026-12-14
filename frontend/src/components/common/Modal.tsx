'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useAnimatedDisclosure } from '@/lib/motion/useAnimatedDisclosure';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = 'lg',
}) => {
  const { shouldRender, isClosing } = useAnimatedDisclosure(isOpen);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!shouldRender) return null;

  const maxWidthMap = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '4xl': 'max-w-4xl',
  };

  return (
    <div
      className={`fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 ${
        isClosing ? 'pointer-events-none' : ''
      }`}
    >
      {/* Backdrop */}
      <div
        data-state={isClosing ? 'closing' : 'open'}
        className="arcade-backdrop fixed inset-0 bg-shade/85"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog container */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        data-state={isClosing ? 'closing' : 'open'}
        className={`arcade-modal-panel relative w-full ${maxWidthMap[maxWidth]} rounded-card border-2 border-ink bg-paper-2 text-ink shadow-[var(--shadow-card)] flex flex-col max-h-[90vh] overflow-hidden font-body`}
      >
        {/* Header */}
        <div className="flex items-start justify-between p-4 sm:p-5 border-b-2 border-rule bg-paper-3 arcade-crt-grille">
          <div className="relative z-10 min-w-0 pr-3">
            <h2 id="modal-title" className="text-lg font-black tracking-[-0.02em] leading-tight text-ink font-body">
              {title}
            </h2>
            {description && <p className="text-xs text-ink-2 mt-1 font-body">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="arcade-motion-icon-btn relative z-10 p-1.5 rounded-none border-2 border-rule bg-paper-2 text-ink-2 hover:text-ink hover:border-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus shrink-0"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">{children}</div>

        {/* Footer */}
        {footer && (
          <div className="flex items-center justify-end gap-2.5 p-3.5 border-t-2 border-rule bg-paper-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
