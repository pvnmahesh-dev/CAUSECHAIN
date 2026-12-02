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
    <div className={`flex items-center gap-1 border-b-2 border-rule overflow-x-auto no-scrollbar ${className}`}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex items-center gap-2 py-2.5 px-3 text-sm font-body font-bold [transition:color_var(--dur-fast)_var(--ease-arcade),background-color_var(--dur-fast)_var(--ease-arcade),border-color_var(--dur-fast)_var(--ease-arcade),transform_var(--dur-fast)_var(--ease-press)] active:translate-y-px whitespace-nowrap border-b-2 -mb-[2px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${
              isActive
                ? 'border-accent-2 text-accent bg-paper-2'
                : 'border-transparent text-ink-2 hover:text-ink hover:bg-paper-2/60'
            }`}
          >
            {tab.icon && <span className="h-3.5 w-3.5 shrink-0" aria-hidden="true">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`text-xs px-1.5 py-0.5 rounded-none font-body font-bold num leading-none border ${
                  isActive
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-paper-3 text-ink-2 border-rule'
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
