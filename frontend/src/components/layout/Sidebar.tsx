'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FolderGit2,
  GitPullRequestDraft,
  Network,
  Archive,
  Bot,
  History,
  GitFork,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getDecisionStats, getEvidenceStats, DEMO_PROJECTS } from '@/data/mockData';
import { CausechainBadgeTile } from '@/components/common/CausechainLogo';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeVariant?: 'violet' | 'cyan' | 'amber';
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
}) => {
  const pathname = usePathname();
  const decisionStats = getDecisionStats();
  const evidenceStats = getEvidenceStats();

  const navItems: NavItem[] = [
    { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    { label: 'My Projects', href: '/projects', icon: FolderGit2, badge: `${DEMO_PROJECTS.length}` },
    { label: 'Decisions', href: '/decisions', icon: GitPullRequestDraft, badge: `${decisionStats.total}` },
    { label: 'Graph Explorer', href: '/graph', icon: Network },
    { label: 'Evidence Vault', href: '/evidence', icon: Archive, badge: `${evidenceStats.total}` },
    { label: 'AI Council', href: '/ai-council', icon: Bot, badge: 'New', badgeVariant: 'violet' },
    { label: 'Time Machine', href: '/time-machine', icon: History },
    { label: 'What-If Lab', href: '/what-if', icon: GitFork, badge: 'Sim', badgeVariant: 'cyan' },
    { label: 'Analytics', href: '/analytics', icon: BarChart3 },
    { label: 'Settings', href: '/settings', icon: Settings },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-paper-2 border-r-2 border-rule select-none font-body">
      {/* Brand Header */}
      <div className="arcade-crt-grille flex items-center justify-between h-16 px-4 border-b-2 border-rule bg-paper-2">
        <Link
          href="/"
          aria-label="Go to CAUSECHAIN home"
          className="group relative z-10 flex items-center gap-3 overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          onClick={onCloseMobile}
        >
          <CausechainBadgeTile size="lg" hoverLift />
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-display text-ink text-sm leading-none">
                CAUSECHAIN
              </span>
              <span className="text-xs text-accent font-body font-bold mt-1 leading-none truncate">
                Decision Archaeologist
              </span>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="arcade-motion-icon-btn relative z-10 hidden lg:flex p-1.5 rounded-none border-2 border-rule bg-paper text-ink-2 hover:text-ink hover:border-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" aria-hidden="true" /> : <ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      {/* Navigation List */}
      <nav aria-label="Sidebar navigation" className="flex-1 py-4 px-3 space-y-1 overflow-y-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative flex items-center gap-3 px-3 py-2.5 min-h-[40px] rounded-none text-sm font-bold border-2 [transition:background-color_var(--dur-micro)_steps(1),color_var(--dur-micro)_steps(1),transform_var(--dur-fast)_var(--ease-press)] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                isActive
                  ? 'bg-accent text-accent-ink border-ink shadow-[4px_4px_0_var(--color-accent-2)]'
                  : 'text-ink-2 border-transparent hover:text-ink hover:bg-paper-3'
              }`}
            >
              <Icon
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-accent-ink' : 'text-accent group-hover:text-accent-2'
                }`}
              />
              {!collapsed && (
                <span className="truncate flex-1">{item.label}</span>
              )}
              {!collapsed && item.badge && (
                <span
                  className={`text-xs font-bold num px-1.5 py-0.5 rounded-none shrink-0 border leading-none ${
                    isActive
                      ? 'bg-paper text-accent-2 border-ink'
                      : item.badgeVariant === 'violet'
                      ? 'bg-paper-3 text-crt-c border-crt-c'
                      : item.badgeVariant === 'cyan'
                      ? 'bg-paper-3 text-accent-2 border-accent-2'
                      : 'bg-paper text-ink-2 border-rule'
                  }`}
                >
                  {item.badge}
                </span>
              )}
              {collapsed && isActive && (
                <span aria-hidden="true" className="absolute right-1.5 h-2 w-2 rounded-none bg-paper border border-ink" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer Info Box */}
      <div className="p-3 border-t-2 border-rule">
        {!collapsed ? (
          <div className="p-3 rounded-card bg-paper border-2 border-rule space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-ink">
              <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Multi-Agent Council</span>
            </div>
            <p className="text-xs text-ink-2 leading-snug">
              4 specialized agents ready for forensic analysis.
            </p>
            <div className="flex items-center gap-2 pt-1 text-xs text-accent-2 font-bold">
              <span aria-hidden="true" className="h-2 w-2 rounded-none bg-accent-2" />
              <span>Council standby</span>
            </div>
          </div>
        ) : (
          <div className="flex justify-center py-2" title="Multi-Agent Council Active">
            <ShieldCheck className="h-5 w-5 text-accent-2" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside
        className={`hidden lg:block shrink-0 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className={`fixed inset-y-0 left-0 z-[var(--z-sticky)] ${
          collapsed ? 'w-20' : 'w-64'
        }`}>
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile drawer backdrop and panel */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-[var(--z-modal)] lg:hidden">
          <div
            className="arcade-backdrop fixed inset-0 bg-shade/85"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sidebar navigation"
            className="arcade-drawer-left fixed inset-y-0 left-0 w-72 max-w-[85vw] border-r-2 border-ink z-10"
          >
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

