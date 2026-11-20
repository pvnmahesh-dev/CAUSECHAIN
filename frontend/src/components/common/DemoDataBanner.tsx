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
      className={`flex items-center gap-2.5 px-3 py-1.5 rounded-[3px] bg-[#131720] border border-[#262F3E] text-slate-300 text-xs ${className}`}
    >
      <Terminal className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span className="font-mono text-[11px] leading-relaxed">
        <strong className="text-amber-400 font-bold uppercase tracking-wider mr-1.5">[FORENSIC TELEMETRY]</strong>
        {message}
      </span>
    </div>
  );
};
