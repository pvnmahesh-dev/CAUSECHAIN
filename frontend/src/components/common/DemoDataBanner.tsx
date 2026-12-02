import React from 'react';
import { Terminal } from 'lucide-react';

interface DemoDataBannerProps {
  message?: string;
  className?: string;
}

export const DemoDataBanner: React.FC<DemoDataBannerProps> = ({
  message = 'Viewing curated forensic decision scenarios. Live database & telemetry hooks active.',
  className = '',
}) => {
  return (
    <div
      className={`arcade-crt-grille flex items-center gap-2.5 px-3.5 py-2 rounded-card bg-paper-2 border-2 border-rule text-ink-2 text-xs font-body ${className}`}
    >
      <Terminal className="h-4 w-4 shrink-0 text-accent relative z-10" aria-hidden="true" />
      <span className="relative z-10 text-xs leading-relaxed">
        <strong className="text-accent font-bold mr-1.5">Telemetry status:</strong>
        {message}
      </span>
    </div>
  );
};
