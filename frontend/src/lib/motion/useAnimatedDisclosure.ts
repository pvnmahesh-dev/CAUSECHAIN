'use client';

import { useEffect, useState } from 'react';
import { usePrefersReducedMotion } from './useReducedMotion';

/**
 * Keeps overlays mounted briefly during exit animations while honoring
 * prefers-reduced-motion by unmounting immediately when reduced motion is active.
 */
export function useAnimatedDisclosure(isOpen: boolean, exitDurationMs = 130) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [prevOpen, setPrevOpen] = useState(isOpen);
  const [shouldRender, setShouldRender] = useState(isOpen);

  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setShouldRender(true);
    } else if (prefersReducedMotion) {
      setShouldRender(false);
    }
  }

  useEffect(() => {
    if (isOpen || !shouldRender) return;
    const timer = window.setTimeout(() => setShouldRender(false), exitDurationMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, shouldRender, exitDurationMs]);

  return {
    shouldRender: isOpen || shouldRender,
    isClosing: !isOpen && shouldRender,
  };
}
