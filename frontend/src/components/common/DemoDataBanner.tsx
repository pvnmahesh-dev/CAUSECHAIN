import React from 'react';
import { Info } from 'lucide-react';

interface DemoDataBannerProps {
  message?: string;
  className?: string;
}

export const DemoDataBanner: React.FC<DemoDataBannerProps> = ({
  message = 'Demonstration Mode: Viewing curated archaeological decision scenarios. Live database & telemetry hooks activate in Phase 3.',
  className = '',
}) => {
  return (
    <div
      className={`flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-[#0D1222] border border-cyan-900/40 text-cyan-300/90 text-xs shadow-sm ${className}`}
    >
      <Info className="h-4 w-4 shrink-0 text-cyan-400" />
      <span className="font-mono text-[11px] leading-relaxed">
        <strong className="text-cyan-300 font-semibold uppercase tracking-wider">Sample Dataset:</strong> {message}
      </span>
    </div>
  );
};

