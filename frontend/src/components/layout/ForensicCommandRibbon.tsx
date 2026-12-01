'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search,
  Menu,
  X,
  ChevronDown,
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
  Plus,
  LogOut,
  User,
  FileText,
} from 'lucide-react';
import { checkBackendHealth, fetchProjects } from '@/services/api';
import { useAuth } from '@/lib/auth/authContext';
import { DEMO_PROJECTS, getDecisionStats, getEvidenceStats } from '@/data/mockData';
import { Project } from '@/types';

interface ForensicCommandRibbonProps {
  onOpenSearch: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  badgeVariant?: 'ochre' | 'emerald' | 'crimson' | 'blueprint' | 'neutral';
}

interface NavPhaseGroup {
  id: string;
  code: string;
  title: string;
  items: NavItem[];
}

export const ForensicCommandRibbon: React.FC<ForensicCommandRibbonProps> = ({ onOpenSearch }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [workspaceDropdownOpen, setWorkspaceDropdownOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'offline'>('checking');
  const [projects, setProjects] = useState<Project[]>(DEMO_PROJECTS);
  const [selectedProject, setSelectedProject] = useState<Project | null>(DEMO_PROJECTS[0] || null);

  const workspaceRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const decisionStats = getDecisionStats();
  const evidenceStats = getEvidenceStats();

  // Load backend health
  useEffect(() => {
    let isMounted = true;
    checkBackendHealth()
      .then(() => {
        if (isMounted) setBackendStatus('connected');
      })
      .catch(() => {
        if (isMounted) setBackendStatus('offline');
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Load live projects if authenticated
  useEffect(() => {
    let isMounted = true;
    const syncProjects = async () => {
      if (isAuthenticated) {
        try {
          const projs = await fetchProjects();
          if (isMounted) {
            setProjects(projs);
            if (projs && projs.length > 0) {
              setSelectedProject(projs[0]);
            } else {
              setSelectedProject(null);
            }
          }
        } catch {
          if (isMounted) {
            setProjects([]);
            setSelectedProject(null);
          }
        }
      } else {
        await Promise.resolve();
        if (isMounted) {
          setProjects(DEMO_PROJECTS);
          setSelectedProject(DEMO_PROJECTS[0]);
        }
      }
    };
    void syncProjects();
    return () => {
      isMounted = false;
    };
  }, [isAuthenticated]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
        setWorkspaceDropdownOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    const handleRouteChange = () => setMobileMenuOpen(false);
    handleRouteChange();
  }, [pathname]);

  const navPhaseGroups: NavPhaseGroup[] = [
    {
      id: 'docket',
      code: '01',
      title: 'DOCKET & REGISTRY',
      items: [
        { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
        {
          label: 'Workspaces',
          href: '/projects',
          icon: FolderGit2,
          badge: `${projects.length}`,
          badgeVariant: 'blueprint',
        },
        {
          label: 'Decisions',
          href: '/decisions',
          icon: GitPullRequestDraft,
          badge: `${decisionStats.total}`,
          badgeVariant: 'ochre',
        },
      ],
    },
    {
      id: 'inquest',
      code: '02',
      title: 'INQUEST & EVIDENCE',
      items: [
        { label: 'Causal Graph', href: '/graph', icon: Network, badge: 'Lineage', badgeVariant: 'blueprint' },
        {
          label: 'Evidence Vault',
          href: '/evidence',
          icon: Archive,
          badge: `${evidenceStats.total}`,
          badgeVariant: 'emerald',
        },
        {
          label: 'AI Council',
          href: '/ai-council',
          icon: Bot,
          badge: 'Deliberate',
          badgeVariant: 'ochre',
        },
      ],
    },
    {
      id: 'temporal',
      code: '03',
      title: 'TEMPORAL & LAB',
      items: [
        { label: 'Time Machine', href: '/time-machine', icon: History },
        { label: 'What-If Lab', href: '/what-if', icon: GitFork, badge: 'Sim', badgeVariant: 'ochre' },
        { label: 'Telemetry', href: '/analytics', icon: BarChart3 },
      ],
    },
  ];

  const getBreadcrumbs = () => {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length === 0) return [{ label: 'Command Overview', href: '/dashboard' }];

    const breadcrumbs = [];
    let currentPath = '';

    for (const part of parts) {
      currentPath += `/${part}`;
      const formattedLabel = part
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      breadcrumbs.push({ label: formattedLabel, href: currentPath });
    }

    return breadcrumbs;
  };

  const breadcrumbs = getBreadcrumbs();

  return (
    <header className="sticky top-0 z-30 flex flex-col w-full border-b border-[#1E2638] bg-[#12161F] shadow-xl shadow-black/40">
      {/* Tier 1: Primary Command Header */}
      <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-[#171E2D] bg-[#0E1118]">
        {/* Left Section: Brand & Workspace Boundary Selector */}
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 -ml-1.5 text-slate-400 hover:text-white rounded-[2px] border border-transparent hover:border-[#1E2638] lg:hidden"
            aria-label="Open forensic navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Forensic Brand Mark */}
          <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0 group">
            <div className="h-7 w-7 rounded-[2px] bg-amber-500 text-slate-950 flex items-center justify-center font-mono font-black text-xs tracking-wider border border-amber-400 shadow-sm group-hover:bg-amber-400 transition-colors">
              CC
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold tracking-tight text-white text-sm leading-none font-sans group-hover:text-amber-200 transition-colors">
                CAUSECHAIN
              </span>
              <span className="text-[9px] text-amber-400 font-mono tracking-widest uppercase mt-0.5 leading-none">
                Decision Intelligence
              </span>
            </div>
          </Link>

          <div className="hidden sm:block h-4 w-px bg-[#1E2638]" />

          {/* Workspace Boundary Selector Dropdown */}
          <div className="relative hidden md:block" ref={workspaceRef}>
            <button
              onClick={() => setWorkspaceDropdownOpen(!workspaceDropdownOpen)}
              className="flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#161C28] border border-[#1E2638] hover:border-[#3E4C63] text-xs font-mono text-slate-200 transition-colors"
              aria-expanded={workspaceDropdownOpen}
              aria-haspopup="true"
            >
              <FolderGit2 className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="truncate max-w-[180px] font-medium">{selectedProject?.name || 'Select Workspace'}</span>
              <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
            </button>

            {workspaceDropdownOpen && (
              <div className="absolute left-0 mt-1.5 w-72 rounded-[2px] border border-[#1E2638] bg-[#161C28] shadow-2xl p-1 z-50 animate-in fade-in-50 duration-100">
                <div className="px-2.5 py-1.5 border-b border-[#1E2638] text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                  Active Architectural Workspaces
                </div>
                <div className="py-1 max-h-60 overflow-y-auto space-y-0.5">
                  {projects.length === 0 ? (
                    <div className="p-3 text-center text-slate-400 text-[10px]">
                      No workspaces found. Initialize one to begin.
                    </div>
                  ) : (
                    projects.map((proj) => (
                      <button
                        key={proj.id}
                        onClick={() => {
                          setSelectedProject(proj);
                          setWorkspaceDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-[2px] text-left text-xs font-mono transition-colors ${
                          selectedProject?.id === proj.id
                            ? 'bg-amber-950/40 text-amber-300 border border-amber-800/60 font-semibold'
                            : 'text-slate-300 hover:bg-[#1F2636]'
                        }`}
                      >
                        <div className="truncate">
                          <p className="truncate">{proj.name}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5 truncate">{proj.category}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0 ml-2">
                          {proj.decisionCount} ADRs
                        </span>
                      </button>
                    ))
                  )}
                </div>
                <div className="p-1 border-t border-[#262F3E]">
                  <Link
                    href="/projects"
                    onClick={() => setWorkspaceDropdownOpen(false)}
                    className="block text-center py-1 text-[11px] font-mono text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    View All Bounded Contexts &rarr;
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center Section: Quick Docket Search Trigger */}
        <div className="flex-1 max-w-md hidden lg:block">
          <button
            onClick={onOpenSearch}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-[3px] bg-[#161B26] border border-[#262F3E] hover:border-[#3E4C63] text-xs font-mono text-slate-400 transition-colors group"
          >
            <div className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5 text-slate-400 group-hover:text-amber-400 transition-colors" />
              <span>Search decisions, evidence, or hashes...</span>
            </div>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-[#1F2636] border border-[#262F3E] rounded-[2px]">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Right Section: Telemetry Indicator, Search trigger (small screen), User & Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Mobile search trigger button */}
          <button
            onClick={onOpenSearch}
            className="p-1.5 rounded-[3px] border border-[#262F3E] bg-[#161B26] text-slate-300 hover:text-white lg:hidden"
            title="Search Docket (Ctrl+K)"
            aria-label="Search Docket"
          >
            <Search className="h-4 w-4 text-amber-400" />
          </button>

          {/* Live Telemetry Heartbeat Indicator */}
          <div
            className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-[10px] font-mono"
            title="Backend REST & SSE Connectivity Status"
          >
            {backendStatus === 'connected' && (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-emerald-400 font-semibold tracking-wider">LIVE TELEMETRY</span>
              </>
            )}
            {backendStatus === 'checking' && (
              <>
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                <span className="text-amber-400">CONNECTING...</span>
              </>
            )}
            {backendStatus === 'offline' && (
              <>
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                <span className="text-rose-400">STANDALONE (OFFLINE)</span>
              </>
            )}
          </div>

          <div className="h-4 w-px bg-[#262F3E] hidden sm:block" />

          {/* User Account / Identity Dropdown */}
          <div className="relative" ref={userMenuRef}>
            <button
              onClick={() => setUserDropdownOpen(!userDropdownOpen)}
              className="flex items-center gap-2 px-2 py-1 rounded-[3px] bg-[#161B26] border border-[#262F3E] hover:border-[#3E4C63] text-xs font-mono transition-colors"
              aria-expanded={userDropdownOpen}
              aria-haspopup="true"
            >
              <div className="h-5 w-5 rounded-[2px] bg-slate-800 text-amber-400 flex items-center justify-center font-bold text-[10px] border border-[#2B3547]">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </div>
              <span className="hidden sm:inline-block max-w-[120px] truncate text-slate-200">
                {user?.name || 'Alex Rivera'}
              </span>
              <span className="hidden xl:inline-block text-[9px] px-1 py-0.2 rounded-[2px] bg-amber-950/50 text-amber-400 border border-amber-800/60 font-bold uppercase">
                {user?.globalRole || 'Lead Arch'}
              </span>
              <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
            </button>

            {userDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-56 rounded-[4px] border border-[#262F3E] bg-[#161B26] shadow-2xl p-1 z-50 animate-in fade-in-50 duration-100 font-mono text-xs">
                <div className="px-3 py-2 border-b border-[#262F3E]">
                  <p className="font-semibold text-slate-100 truncate">{user?.name || 'Alex Rivera'}</p>
                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                    {user?.email || 'alex.rivera@causechain.internal'}
                  </p>
                  <div className="mt-1.5">
                    <span className="text-[9px] px-1.5 py-0.5 rounded-[2px] bg-amber-950/60 text-amber-300 border border-amber-800/60 uppercase font-bold">
                      Role: {user?.globalRole || 'Lead Architect'}
                    </span>
                  </div>
                </div>

                <div className="py-1">
                  <Link
                    href="/settings"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-1.5 text-slate-300 hover:text-white hover:bg-[#1F2636] rounded-[2px] transition-colors"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-400" />
                    <span>Workspace Settings</span>
                  </Link>
                  <Link
                    href="/decisions"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-1.5 text-slate-300 hover:text-white hover:bg-[#1F2636] rounded-[2px] transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-400" />
                    <span>My Assigned ADRs</span>
                  </Link>
                </div>

                <div className="pt-1 border-t border-[#262F3E]">
                  {isAuthenticated ? (
                    <button
                      onClick={async () => {
                        setUserDropdownOpen(false);
                        await logout();
                        router.push('/login');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-rose-400 hover:bg-rose-950/30 rounded-[2px] transition-colors"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out Session</span>
                    </button>
                  ) : (
                    <Link
                      href="/login"
                      onClick={() => setUserDropdownOpen(false)}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-amber-400 hover:bg-[#1F2636] rounded-[2px] transition-colors"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>Sign In / Switch Profile</span>
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tier 2: Operational Docket Ribbon (Desktop Workflow Rail) */}
      <nav
        aria-label="Investigative workflow phases"
        className="hidden lg:flex items-center justify-between h-10 px-4 sm:px-6 bg-[#0E1219] overflow-x-auto no-scrollbar select-none text-xs font-mono"
      >
        <div className="flex items-center gap-5">
          {navPhaseGroups.map((group, groupIdx) => (
            <React.Fragment key={group.id}>
              {groupIdx > 0 && <div className="h-4 w-px bg-[#262F3E]" />}

              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mr-1">
                  {group.code} {group.title}:
                </span>

                <div className="flex items-center gap-1">
                  {group.items.map((item) => {
                    const isActive =
                      pathname === item.href ||
                      (item.href !== '/dashboard' && pathname.startsWith(item.href));
                    const Icon = item.icon;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] transition-colors ${
                          isActive
                            ? 'bg-[#181F2B] text-amber-300 font-bold border border-amber-500/40 shadow-sm'
                            : 'text-slate-300 hover:text-white hover:bg-[#161B26]'
                        }`}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 ${
                            isActive ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        />
                        <span>{item.label}</span>

                        {item.badge && (
                          <span
                            className={`text-[9px] px-1 py-0.2 rounded-[2px] font-mono leading-none ${
                              isActive
                                ? 'bg-amber-400 text-slate-950 font-bold'
                                : 'bg-[#1F2636] text-slate-300 border border-[#2B3547]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </React.Fragment>
          ))}
        </div>

        {/* Far Right Action Buttons */}
        <div className="flex items-center gap-2 shrink-0 ml-4">
          <Link
            href="/evidence"
            className="flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-[#161B26] hover:bg-[#1F2636] border border-[#262F3E] text-slate-200 hover:text-white text-[11px] font-mono transition-colors"
          >
            <Plus className="h-3 w-3 text-emerald-400" />
            <span>Ingest Evidence</span>
          </Link>

          <Link
            href="/decisions?create=true"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px] font-mono border border-amber-400 transition-colors"
          >
            <Plus className="h-3 w-3" />
            <span>Draft ADR</span>
          </Link>
        </div>
      </nav>

      {/* Tier 3: Contextual Breadcrumb Trail */}
      <div className="h-7 px-4 sm:px-6 bg-[#0A0D13] border-t border-[#1C222D] flex items-center justify-between text-[11px] font-mono text-slate-400">
        <nav aria-label="Breadcrumb navigation" className="flex items-center gap-1.5 overflow-hidden">
          <Link href="/dashboard" className="text-slate-400 hover:text-slate-200 transition-colors">
            CAUSECHAIN
          </Link>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400 hidden sm:inline">
            WORKSPACE: {selectedProject ? selectedProject.name.toUpperCase() : 'NONE'}
          </span>
          <span className="text-slate-600 hidden sm:inline">/</span>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.href}>
                {idx > 0 && <span className="text-slate-600">/</span>}
                {isLast ? (
                  <span className="text-amber-400 font-bold uppercase tracking-wider truncate">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="text-slate-400 hover:text-slate-200 transition-colors truncate"
                  >
                    {crumb.label.toUpperCase()}
                  </Link>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 text-[10px] text-slate-400 shrink-0">
          <span>SCHEMA: POSTGRESQL + PGVECTOR</span>
          <span>&bull;</span>
          <span>EVIDENCE: MONGODB AUDIT VAULT</span>
        </div>
      </div>

      {/* Mobile / Tablet Responsive Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />

          <div className="relative w-full max-w-xs bg-[#131720] border-r border-[#262F3E] flex flex-col h-full z-10 p-4 overflow-y-auto font-mono">
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#262F3E]">
              <div className="flex items-center gap-2">
                <div className="h-6 w-6 rounded-[2px] bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">
                  CC
                </div>
                <span className="font-extrabold text-white text-sm">CAUSECHAIN</span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mobile Workspace Selector */}
            <div className="py-3 border-b border-[#262F3E]">
              <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-1.5">
                Active Workspace
              </p>
              <select
                value={selectedProject?.id || ''}
                onChange={(e) => {
                  const found = projects.find((p) => p.id === e.target.value);
                  if (found) setSelectedProject(found);
                }}
                className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-xs text-slate-200 focus:outline-none focus:border-amber-400 font-mono"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Navigation Phase Groups */}
            <div className="flex-1 py-3 space-y-4">
              {navPhaseGroups.map((group) => (
                <div key={group.id} className="space-y-1">
                  <div className="text-[10px] font-bold text-amber-400 uppercase tracking-widest px-2 py-0.5">
                    {group.code} {group.title}
                  </div>
                  {group.items.map((item) => {
                    const isActive =
                      pathname === item.href ||
                      (item.href !== '/dashboard' && pathname.startsWith(item.href));
                    const Icon = item.icon;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between px-3 py-2 rounded-[2px] text-xs transition-colors ${
                          isActive
                            ? 'bg-amber-950/40 text-amber-300 font-bold border border-amber-800/60'
                            : 'text-slate-300 hover:bg-[#161B26]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 text-slate-400" />
                          <span>{item.label}</span>
                        </div>
                        {item.badge && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-[2px] bg-[#1F2636] text-slate-300 border border-[#2B3547]">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ))}

              <div className="pt-2 border-t border-[#262F3E]">
                <Link
                  href="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-[2px] text-xs text-slate-300 hover:bg-[#161B26]"
                >
                  <Settings className="h-4 w-4 text-slate-400" />
                  <span>Workspace Settings</span>
                </Link>
              </div>
            </div>

            {/* Mobile Actions */}
            <div className="pt-3 border-t border-[#262F3E] space-y-2">
              <Link
                href="/decisions?create=true"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-[2px] bg-amber-500 text-slate-950 font-bold text-xs"
              >
                <Plus className="h-4 w-4" />
                <span>Draft Decision Record</span>
              </Link>
              <Link
                href="/evidence"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-200 text-xs"
              >
                <Plus className="h-4 w-4 text-emerald-400" />
                <span>Ingest Evidence Artifact</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
