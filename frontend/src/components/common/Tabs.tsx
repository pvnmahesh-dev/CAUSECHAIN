import React from 'react';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}

export const Tabs: React.FC<TabsProps> = ({ tabs, activeTab, onChange, className = '' }) => {
  return (
    <div className={`flex items-center gap-1 border-b border-[#1E2638] overflow-x-auto no-scrollbar ${className}`}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={`flex items-center gap-2 py-2 px-3 text-xs font-mono transition-colors whitespace-nowrap border-b-2 -mb-px ${isActive
                ? 'border-amber-400 text-amber-300 bg-amber-950/20 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-[#3E4C63]'
              }`}
          >
            {tab.icon && <span className="h-3.5 w-3.5 shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-[2px] font-mono ${isActive
                    ? 'bg-amber-400/20 text-amber-300 font-bold'
                    : 'bg-[#161C28] text-slate-400'
                  }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
