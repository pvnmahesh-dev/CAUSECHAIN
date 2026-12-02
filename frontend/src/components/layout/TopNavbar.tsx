'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  Bell,
  Menu,
  ChevronDown,
  User,
  LogOut,
  FolderGit2,
} from 'lucide-react';
import { checkBackendHealth } from '@/services/api';
import { ConnectionStatusBadge } from '@/components/realtime/ConnectionStatusBadge';
import { CollaboratorPresencePile } from '@/components/realtime/CollaboratorPresencePile';
import { LiveActivityFeed } from '@/components/realtime/LiveActivityFeed';
import { useSocket } from '@/lib/realtime/SocketContext';

interface TopNavbarProps {
  onOpenMobileSidebar: () => void;
  onOpenSearch: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  onOpenMobileSidebar,
  onOpenSearch,
}) => {
  const pathname = usePathname();
  const { unreadNotificationCount } = useSocket();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [, setBackendStatus] = useState<'checking' | 'connected' | 'offline'>('checking');

  // Verify real backend status from Phase 1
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

  // Format breadcrumbs from pathname
  const getBreadcrumbs = () => {
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length === 0) return [{ label: 'Overview', href: '/dashboard' }];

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
    <header className="arcade-crt-grille sticky top-0 z-[var(--z-sticky)] h-16 bg-paper-2 border-b-2 border-rule flex items-center justify-between px-4 sm:px-6 font-body">
      {/* Left section: mobile hamburger & breadcrumbs */}
      <div className="relative z-10 flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="arcade-motion-icon-btn min-h-[44px] min-w-[44px] flex items-center justify-center -ml-2 text-ink-2 hover:text-ink rounded-none border-2 border-transparent hover:border-rule lg:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          aria-label="Open mobile navigation"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-body min-w-0">
          <Link
            href="/dashboard"
            className="text-ink-2 hover:text-accent-2 transition-colors duration-[var(--dur-micro)] font-bold hidden sm:inline focus-visible:outline-2 focus-visible:outline-focus"
          >
            CAUSECHAIN
          </Link>
          <span className="text-muted hidden sm:inline" aria-hidden="true">/</span>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.href}>
                {idx > 0 && <span className="text-muted" aria-hidden="true">/</span>}
                {isLast ? (
                  <span className="text-accent font-bold truncate">{crumb.label}</span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="text-ink-2 hover:text-accent-2 transition-colors duration-[var(--dur-micro)] font-bold truncate focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    {crumb.label}
                  </Link>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Center / Right section */}
      <div className="relative z-10 flex items-center gap-3 sm:gap-4 shrink-0">
        {/* Global Search trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search decisions and evidence"
          className="arcade-motion-icon-btn flex items-center gap-2 px-2.5 sm:px-3 py-1.5 min-h-[36px] whitespace-nowrap rounded-none bg-paper hover:bg-paper-3 border-2 border-muted hover:border-accent-2 text-ink-2 hover:text-ink text-xs w-auto sm:w-56 md:w-64 justify-between focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline truncate">Search decisions, evidence…</span>
          </span>
          <kbd className="hidden md:inline-block font-mono text-xs bg-paper-3 text-ink-2 px-1.5 py-0.5 rounded-none border border-rule">
            Ctrl+K
          </kbd>
        </button>

        {/* Live Collaborator Presence Pile */}
        <CollaboratorPresencePile />

        {/* Real-time Connection Status Badge */}
        <ConnectionStatusBadge />

        {/* Real-time Activity Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen(!notificationsOpen);
              setUserDropdownOpen(false);
            }}
            className="arcade-motion-icon-btn min-h-[36px] min-w-[36px] flex items-center justify-center p-2 rounded-none bg-paper hover:bg-paper-3 border-2 border-muted hover:border-accent-2 text-ink-2 hover:text-ink relative focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            aria-label="Live Activity Notifications"
            aria-expanded={notificationsOpen}
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadNotificationCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-none bg-accent text-accent-ink border border-ink font-bold text-xs flex items-center justify-center num leading-none">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </button>

          {/* Live Activity Feed dropdown */}
          <LiveActivityFeed
            isOpen={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
          />
        </div>

        {/* User profile dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setUserDropdownOpen(!userDropdownOpen);
              setNotificationsOpen(false);
            }}
            aria-expanded={userDropdownOpen}
            aria-haspopup="true"
            className="flex items-center gap-2 p-1 pl-1.5 min-h-[36px] whitespace-nowrap rounded-none bg-paper hover:bg-paper-3 border-2 border-muted hover:border-accent-2 transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <div className="h-7 w-7 rounded-none bg-accent text-accent-ink border border-ink flex items-center justify-center text-xs font-display">
              AR
            </div>
            <div className="hidden xl:flex flex-col text-left pr-1">
              <span className="text-xs font-bold text-ink leading-tight">Alex Rivera</span>
              <span className="text-xs text-muted leading-tight">Lead Architect</span>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-ink-2 pr-0.5" aria-hidden="true" />
          </button>

          {userDropdownOpen && (
            <div className="arcade-dropdown absolute right-0 mt-2 w-60 rounded-card border-2 border-ink bg-paper-2 shadow-[var(--shadow-card)] p-1.5 text-xs space-y-1 z-[var(--z-dropdown)] font-body">
              <div className="p-2.5 border-b border-rule space-y-1">
                <p className="font-bold text-ink">Alex Rivera</p>
                <p className="text-xs text-muted truncate">alex.rivera@causechain.internal</p>
                <span className="inline-block px-2 py-0.5 mt-1 rounded-none bg-paper-3 text-accent font-bold text-xs border border-accent">
                  Architect (Admin)
                </span>
              </div>
              <Link
                href="/settings"
                onClick={() => setUserDropdownOpen(false)}
                className="flex items-center gap-2.5 p-2 rounded-none text-ink-2 hover:bg-accent hover:text-accent-ink arcade-cursor-row font-bold focus-visible:outline-2 focus-visible:outline-focus"
              >
                <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Account &amp; Credentials</span>
              </Link>
              <Link
                href="/projects"
                onClick={() => setUserDropdownOpen(false)}
                className="flex items-center gap-2.5 p-2 rounded-none text-ink-2 hover:bg-accent hover:text-accent-ink arcade-cursor-row font-bold focus-visible:outline-2 focus-visible:outline-focus"
              >
                <FolderGit2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>My Active Projects</span>
              </Link>
              <div className="pt-1 border-t border-rule">
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen(false)}
                  className="w-full flex items-center gap-2.5 p-2 rounded-none text-crt-r hover:bg-crt-r hover:text-accent-ink font-bold transition-colors duration-[var(--dur-micro)] text-left focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
