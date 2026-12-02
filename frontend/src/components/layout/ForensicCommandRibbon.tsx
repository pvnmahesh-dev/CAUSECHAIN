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
import { useAnimatedDisclosure } from '@/lib/motion/useAnimatedDisclosure';
import { CausechainBadgeTile } from '@/components/common/CausechainLogo';

interface ForensicCommandRibbonProps {
  onOpenSearch: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export const ForensicCommandRibbon: React.FC<ForensicCommandRibbonProps> = ({ onOpenSearch }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileDrawer = useAnimatedDisclosure(mobileMenuOpen);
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

  // Close dropdowns and mobile drawer on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setWorkspaceDropdownOpen(false);
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    const handleRouteChange = () => setMobileMenuOpen(false);
    handleRouteChange();
  }, [pathname]);

  const navItems: NavItem[] = [
    { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
    {
      label: 'Workspaces',
      href: '/projects',
      icon: FolderGit2,
      badge: `${projects.length}`,
    },
    {
      label: 'Decisions',
      href: '/decisions',
      icon: GitPullRequestDraft,
      badge: `${decisionStats.total}`,
    },
    { label: 'Causal Graph', href: '/graph', icon: Network },
    {
      label: 'Evidence Vault',
      href: '/evidence',
      icon: Archive,
      badge: `${evidenceStats.total}`,
    },
    { label: 'AI Council', href: '/ai-council', icon: Bot },
    { label: 'Time Machine', href: '/time-machine', icon: History },
    { label: 'What-If Lab', href: '/what-if', icon: GitFork },
    { label: 'Telemetry', href: '/analytics', icon: BarChart3 },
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
    <header className="sticky top-0 z-[var(--z-sticky-nav)] flex flex-col w-full border-b-2 border-rule bg-paper-2 font-body">
      {/* Tier 1: Primary Command Header */}
      <div className="arcade-crt-grille relative z-[var(--z-dropdown)] h-16 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-rule bg-paper-2">
        {/* Left Section: Brand & Workspace Boundary Selector */}
        <div className="relative z-10 flex-1 lg:flex-initial flex items-center gap-3 sm:gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="arcade-motion-icon-btn min-h-[44px] min-w-[44px] flex items-center justify-center -ml-2 text-ink-2 hover:text-ink rounded-none border-2 border-transparent hover:border-rule md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            aria-label="Open forensic navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Arcade Brand Mark */}
          <Link
            href="/"
            aria-label="Go to CAUSECHAIN home"
            className="flex items-center gap-2.5 shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <CausechainBadgeTile size="md" hoverLift />
            <div className="flex flex-col">
              <span className="font-display text-ink text-sm leading-none group-hover:text-accent-2 transition-colors duration-[var(--dur-micro)]">
                CAUSECHAIN
              </span>
              <span className="text-xs text-accent font-body font-bold mt-1 leading-none">
                Decision Intelligence
              </span>
            </div>
          </Link>

          <div className="hidden sm:block h-5 w-[2px] bg-rule" aria-hidden="true" />

          {/* Workspace Boundary Selector Dropdown */}
          <div className="relative hidden md:block min-w-0 max-w-full" ref={workspaceRef}>
            <button
              type="button"
              onClick={() => setWorkspaceDropdownOpen(!workspaceDropdownOpen)}
              className="arcade-motion-icon-btn flex items-center gap-2 max-w-full min-w-0 px-2.5 lg:px-3 py-1.5 min-h-[36px] rounded-none bg-paper border-2 border-muted hover:border-accent-2 text-xs font-body font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              aria-expanded={workspaceDropdownOpen}
              aria-haspopup="true"
            >
              <FolderGit2 className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
              <span className="truncate min-w-0 max-w-[180px]">{selectedProject?.name || 'Select Workspace'}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-ink-2 shrink-0 [transition:transform_var(--dur-fast)_var(--ease-arcade)] ${
                  workspaceDropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {workspaceDropdownOpen && (
              <div className="arcade-dropdown absolute left-0 mt-2 w-72 rounded-card border-2 border-ink bg-paper-2 shadow-[var(--shadow-card)] p-1.5 z-[var(--z-dropdown)]">
                <div className="px-2.5 py-1.5 border-b border-rule text-xs font-body font-bold text-muted">
                  Active architectural workspaces
                </div>
                <div className="py-1 max-h-60 overflow-y-auto space-y-1">
                  {projects.length === 0 ? (
                    <div className="p-3 text-center text-muted text-xs">
                      No workspaces found. Initialize one to begin.
                    </div>
                  ) : (
                    projects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          setSelectedProject(proj);
                          setWorkspaceDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-none text-left text-xs font-body arcade-cursor-row focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus ${selectedProject?.id === proj.id
                          ? 'bg-accent text-accent-ink font-bold'
                          : 'text-ink-2'
                          }`}
                      >
                        <div className="truncate min-w-0">
                          <p className="truncate font-bold">{proj.name}</p>
                          <p
                            className={`text-xs mt-0.5 truncate ${selectedProject?.id === proj.id ? 'text-accent-ink/80' : 'text-muted'
                              }`}
                          >
                            {proj.category}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold num shrink-0 ml-2 ${selectedProject?.id === proj.id ? 'text-accent-ink' : 'text-accent-2'
                            }`}
                        >
                          {proj.decisionCount} ADRs
                        </span>
                      </button>
                    ))
                  )}
                </div>
                <div className="pt-1.5 border-t border-rule">
                  <Link
                    href="/projects"
                    onClick={() => setWorkspaceDropdownOpen(false)}
                    className="block text-center py-1.5 text-xs font-body font-bold text-accent-2 hover:text-accent underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    View all bounded contexts
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center Section: Quick Docket Search Trigger */}
        <div className="relative z-10 flex-1 max-w-md hidden lg:block">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search decisions, evidence, or hashes"
            className="arcade-motion-icon-btn w-full flex items-center justify-between whitespace-nowrap px-3 py-1.5 min-h-[36px] rounded-none bg-paper border-2 border-muted hover:border-accent-2 text-xs font-body text-ink-2 hover:text-ink group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Search className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
              <span className="truncate">Search decisions, evidence, or hashes…</span>
            </div>
            <kbd className="px-1.5 py-0.5 text-xs font-mono text-ink-2 bg-paper-3 border border-rule rounded-none shrink-0">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Right Section: Telemetry Indicator, Search trigger (small screen), User & Actions */}
        <div className="relative z-10 flex items-center gap-2.5 shrink-0">
          {/* Mobile search trigger button */}
          <button
            type="button"
            onClick={onOpenSearch}
            className="arcade-motion-icon-btn min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-none border-2 border-muted bg-paper text-ink hover:border-accent-2 lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            title="Search Docket (Ctrl+K)"
            aria-label="Search Docket"
          >
            <Search className="h-4 w-4 text-accent" aria-hidden="true" />
          </button>

          {/* Live Telemetry Status Indicator */}
          <div
            className="hidden sm:flex items-center gap-2 px-2.5 py-1 min-h-[36px] rounded-none bg-paper border-2 border-rule text-xs font-body font-bold"
            title="Backend REST & SSE Connectivity Status"
            role="status"
          >
            {backendStatus === 'connected' && (
              <>
                <span aria-hidden="true" className="h-2 w-2 rounded-none bg-accent-2" />
                <span className="text-accent-2">Live telemetry</span>
              </>
            )}
            {backendStatus === 'checking' && (
              <>
                <span aria-hidden="true" className="h-2 w-2 rounded-none bg-accent" />
                <span className="text-accent">Connecting…</span>
              </>
            )}
            {backendStatus === 'offline' && (
              <>
                <span aria-hidden="true" className="h-2 w-2 rounded-none bg-crt-r" />
                <span className="text-crt-r">Offline</span>
              </>
            )}
          </div>

          <div className="h-5 w-[2px] bg-rule hidden sm:block" aria-hidden="true" />

          {/* User Account / Identity Dropdown */}
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setUserDropdownOpen(!userDropdownOpen)}
              className="arcade-motion-icon-btn flex items-center gap-2 px-2.5 py-1 min-h-[36px] rounded-none bg-paper border-2 border-muted hover:border-accent-2 text-xs font-body font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              aria-expanded={userDropdownOpen}
              aria-haspopup="true"
            >
              <div className="h-6 w-6 rounded-none bg-accent text-accent-ink flex items-center justify-center font-display text-xs border border-ink shrink-0">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </div>
              <span className="hidden sm:inline-block max-w-[120px] truncate text-ink">
                {user?.name || 'Alex Rivera'}
              </span>
              <span className="hidden xl:inline-block text-xs px-1.5 py-0.5 rounded-none bg-paper-3 text-accent border border-accent font-bold">
                {user?.globalRole || 'Lead Arch'}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-ink-2 shrink-0 [transition:transform_var(--dur-fast)_var(--ease-arcade)] ${
                  userDropdownOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {userDropdownOpen && (
              <div className="arcade-dropdown absolute right-0 mt-2 w-60 rounded-card border-2 border-ink bg-paper-2 shadow-[var(--shadow-card)] p-1.5 z-[var(--z-dropdown)] font-body text-xs">
                <div className="px-3 py-2 border-b border-rule">
                  <p className="font-bold text-ink truncate">{user?.name || 'Alex Rivera'}</p>
                  <p className="text-xs text-muted truncate mt-0.5">
                    {user?.email || 'alex.rivera@causechain.internal'}
                  </p>
                  <div className="mt-2">
                    <span className="inline-block text-xs px-1.5 py-0.5 rounded-none bg-paper-3 text-accent border border-accent font-bold">
                      Role: {user?.globalRole || 'Lead Architect'}
                    </span>
                  </div>
                </div>

                <div className="py-1 space-y-0.5">
                  <Link
                    href="/settings"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-ink-2 hover:bg-accent hover:text-accent-ink rounded-none arcade-cursor-row font-bold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                  >
                    <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Workspace Settings</span>
                  </Link>
                  <Link
                    href="/decisions"
                    onClick={() => setUserDropdownOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-ink-2 hover:bg-accent hover:text-accent-ink rounded-none arcade-cursor-row font-bold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>My Assigned ADRs</span>
                  </Link>
                </div>

                <div className="pt-1 border-t border-rule">
                  {isAuthenticated ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setUserDropdownOpen(false);
                        await logout();
                        router.push('/login');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-crt-r hover:bg-crt-r hover:text-accent-ink rounded-none font-bold transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Sign Out Session</span>
                    </button>
                  ) : (
                    <Link
                      href="/login"
                      onClick={() => setUserDropdownOpen(false)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-accent-2 hover:bg-accent hover:text-accent-ink rounded-none arcade-cursor-row font-bold focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Sign In / Switch Profile</span>
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tier 2: Operational Docket Ribbon (Single Flat Navigation Row) */}
      <nav
        aria-label="Primary workspace navigation"
        className="hidden md:flex flex-wrap min-[1360px]:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 min-h-[46px] px-4 sm:px-6 py-1.5 bg-paper select-none text-xs font-body"
      >
        <div className="flex flex-wrap items-center gap-0.5 sm:gap-1 min-w-0 min-[1360px]:contents">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(item.href));
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-none font-bold whitespace-nowrap shrink-0 border-2 [transition:background-color_var(--dur-micro)_steps(1),color_var(--dur-micro)_steps(1),border-color_var(--dur-fast)_var(--ease-arcade),transform_var(--dur-fast)_var(--ease-press)] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${isActive
                  ? 'bg-accent text-accent-ink border-ink'
                  : 'text-ink-2 border-transparent hover:text-ink hover:bg-paper-3'
                  }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-accent-ink' : 'text-accent'
                    }`}
                />
                <span>{item.label}</span>

                {item.badge && (
                  <span
                    className={`inline-block text-xs px-1.5 py-0.5 rounded-none font-bold num leading-none border ${isActive
                      ? 'bg-paper text-accent-2 border-ink'
                      : 'bg-paper-2 text-ink-2 border-rule'
                      }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* Far Right Action Buttons (participate in unified row distribution on desktop >=1360px) */}
        <div className="flex items-center gap-2 shrink-0 ml-auto min-[1360px]:contents">
          <Link
            href="/evidence"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-none bg-paper-2 hover:bg-paper-3 border-2 border-ink text-ink text-xs font-bold whitespace-nowrap shadow-[3px_3px_0_var(--color-accent-2)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--color-accent-2)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-accent-2)] [transition:translate_var(--dur-fast)_var(--ease-press),box-shadow_var(--dur-fast)_var(--ease-press),background-color_var(--dur-fast)_var(--ease-arcade)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Plus className="h-3.5 w-3.5 text-accent-2" aria-hidden="true" />
            <span>Ingest Evidence</span>
          </Link>

          <Link
            href="/decisions?create=true"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-none bg-accent text-accent-ink font-bold text-xs whitespace-nowrap border-2 border-ink shadow-[3px_3px_0_var(--color-accent-2)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--color-accent-2)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-accent-2)] [transition:translate_var(--dur-fast)_var(--ease-press),box-shadow_var(--dur-fast)_var(--ease-press),background-color_var(--dur-fast)_var(--ease-arcade)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Draft ADR</span>
          </Link>
        </div>
      </nav>

      {/* Tier 3: Contextual Breadcrumb Trail */}
      <div className="min-h-[30px] px-4 sm:px-6 bg-paper-3 border-t border-rule flex items-center justify-between gap-4 text-xs font-body text-ink-2">
        <nav aria-label="Breadcrumb navigation" className="flex items-center gap-2 min-w-0 overflow-hidden">
          <Link
            href="/dashboard"
            className="text-ink-2 hover:text-accent-2 font-bold transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-focus"
          >
            CAUSECHAIN
          </Link>
          <span className="text-muted" aria-hidden="true">/</span>
          <span className="text-muted hidden sm:inline truncate">
            Workspace: {selectedProject ? selectedProject.name : 'None'}
          </span>
          <span className="text-muted hidden sm:inline" aria-hidden="true">/</span>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.href}>
                {idx > 0 && <span className="text-muted" aria-hidden="true">/</span>}
                {isLast ? (
                  <span className="text-accent font-bold truncate">
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="text-ink-2 hover:text-accent-2 font-bold transition-colors duration-[var(--dur-micro)] truncate focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    {crumb.label}
                  </Link>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-3 text-xs text-muted shrink-0">
          <span>PostgreSQL + pgvector</span>
          <span className="border-l border-rule pl-3">MongoDB Audit Vault</span>
        </div>
      </div>

      {/* Mobile Responsive Drawer Overlay */}
      {mobileDrawer.shouldRender && (
        <div
          className={`fixed inset-0 z-[var(--z-modal)] flex md:hidden ${
            mobileDrawer.isClosing ? 'pointer-events-none' : ''
          }`}
        >
          <div
            data-state={mobileDrawer.isClosing ? 'closing' : 'open'}
            className="arcade-backdrop fixed inset-0 bg-shade/85"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            data-state={mobileDrawer.isClosing ? 'closing' : 'open'}
            className="arcade-drawer-left relative w-full max-w-xs bg-paper-2 border-r-2 border-ink flex flex-col h-full z-10 p-4 overflow-y-auto font-body"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-rule">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Go to CAUSECHAIN home"
                className="flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <CausechainBadgeTile size="sm" shadow={false} />
                <span className="font-display text-ink text-sm">CAUSECHAIN</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="arcade-motion-icon-btn min-h-[44px] min-w-[44px] flex items-center justify-center p-1.5 text-ink-2 hover:text-ink border-2 border-rule bg-paper-3 rounded-none focus-visible:outline-2 focus-visible:outline-focus"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Mobile Workspace Selector */}
            <div className="py-3 border-b border-rule">
              <label
                htmlFor="mobile-workspace-select"
                className="block text-xs font-bold text-ink-2 mb-1.5"
              >
                Active workspace
              </label>
              <select
                id="mobile-workspace-select"
                value={selectedProject?.id || ''}
                onChange={(e) => {
                  const found = projects.find((p) => p.id === e.target.value);
                  if (found) setSelectedProject(found);
                }}
                className="w-full px-3 py-2 min-h-[44px] rounded-none bg-paper border-2 border-muted text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-focus font-body"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Navigation Links */}
            <div className="flex-1 py-3 space-y-1">
              {navItems.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/dashboard' && pathname.startsWith(item.href));
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center justify-between px-3 py-2.5 min-h-[44px] rounded-none text-sm font-bold border-2 [transition:background-color_var(--dur-micro)_steps(1)] focus-visible:outline-2 focus-visible:outline-focus ${isActive
                      ? 'bg-accent text-accent-ink border-ink'
                      : 'text-ink-2 border-transparent hover:bg-paper-3 hover:text-ink'
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        aria-hidden="true"
                        className={`h-4 w-4 ${isActive ? 'text-accent-ink' : 'text-accent'}`}
                      />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded-none font-bold num border ${isActive
                          ? 'bg-paper text-accent-2 border-ink'
                          : 'bg-paper-3 text-ink-2 border-rule'
                          }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}

              <div className="pt-2 border-t border-rule">
                <Link
                  href="/settings"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] rounded-none text-sm font-bold text-ink-2 hover:bg-paper-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <Settings className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>Workspace Settings</span>
                </Link>
              </div>
            </div>

            {/* Mobile Actions */}
            <div className="pt-3 border-t-2 border-rule space-y-2.5">
              <Link
                href="/decisions?create=true"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-none bg-accent text-accent-ink font-bold text-sm border-2 border-ink shadow-[var(--shadow-card)] focus-visible:outline-2 focus-visible:outline-focus"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Draft Decision Record</span>
              </Link>
              <Link
                href="/evidence"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 min-h-[44px] rounded-none bg-paper border-2 border-ink text-ink font-bold text-sm shadow-[4px_4px_0_var(--color-accent-2)] focus-visible:outline-2 focus-visible:outline-focus"
              >
                <Plus className="h-4 w-4 text-accent-2" aria-hidden="true" />
                <span>Ingest Evidence Artifact</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
