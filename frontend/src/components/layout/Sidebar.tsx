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
    <div className="flex flex-col h-full bg-[#0D1222] border-r border-[#273249] select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-[#273249]/80">
        <Link
          href="/dashboard"
          className="flex items-center gap-3 overflow-hidden"
          onClick={onCloseMobile}
        >
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 p-0.5 shrink-0 shadow-md shadow-violet-950/50 flex items-center justify-center font-mono font-bold text-white text-sm">
            <span>CC</span>
          </div>
          {!collapsed && (
            <div className="flex flex-col">
              <span className="font-extrabold tracking-tight text-white text-base leading-none">
                CAUSECHAIN
              </span>
              <span className="text-[10px] text-cyan-400 font-mono tracking-widest uppercase mt-1">
                Decision Archaeologist
              </span>
            </div>
          )}
        </Link>
        <button
          onClick={onToggleCollapse}
          className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto no-scrollbar">
        {navItems.map((item) => {
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-gradient-to-r from-violet-600/20 to-cyan-500/10 text-white border border-violet-500/40 shadow-sm shadow-violet-950/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#11182A] border border-transparent'
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 transition-colors ${
                  isActive ? 'text-cyan-400' : 'text-slate-400 group-hover:text-slate-200'
                }`}
              />
              {!collapsed && (
                <span className="truncate flex-1 tracking-tight">{item.label}</span>
              )}
              {!collapsed && item.badge && (
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full shrink-0 ${
                    item.badgeVariant === 'violet'
                      ? 'bg-violet-900/60 text-violet-300 border border-violet-700/50'
                      : item.badgeVariant === 'cyan'
                      ? 'bg-cyan-900/60 text-cyan-300 border border-cyan-700/50'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  {item.badge}
                </span>
              )}
              {collapsed && isActive && (
                <span className="absolute right-1 h-2 w-2 rounded-full bg-cyan-400" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer Info Box */}
      <div className="p-3 border-t border-[#273249]/80">
        {!collapsed ? (
          <div className="p-3 rounded-xl bg-[#11182A] border border-[#273249] space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              <span>Multi-Agent Council</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              4 specialized agents ready for forensic analysis.
            </p>
            <div className="flex items-center gap-1.5 pt-1 text-[10px] text-emerald-400 font-mono">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Council Standby</span>
            </div>
          </div>
        ) : (
          <div className="flex justify-center py-2" title="Multi-Agent Council Active">
            <ShieldCheck className="h-5 w-5 text-cyan-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-300 ease-in-out ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className={`fixed inset-y-0 left-0 z-30 transition-all duration-300 ease-in-out ${
          collapsed ? 'w-20' : 'w-64'
        }`}>
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile drawer backdrop and panel */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl z-50 animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};

