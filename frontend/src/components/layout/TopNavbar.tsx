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
    <header className="sticky top-0 z-20 h-16 bg-[#080B16]/90 backdrop-blur-md border-b border-[#273249] flex items-center justify-between px-4 sm:px-6">
      {/* Left section: mobile hamburger & breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileSidebar}
          className="p-2 -ml-2 text-slate-400 hover:text-white rounded-lg lg:hidden"
          aria-label="Open mobile navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
          <Link
            href="/dashboard"
            className="text-slate-400 hover:text-slate-200 transition-colors font-medium hidden sm:inline"
          >
            CAUSECHAIN
          </Link>
          <span className="text-slate-600 hidden sm:inline">/</span>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.href}>
                {idx > 0 && <span className="text-slate-600">/</span>}
                {isLast ? (
                  <span className="text-cyan-400 font-semibold tracking-tight">{crumb.label}</span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="text-slate-400 hover:text-slate-200 transition-colors"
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
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Global Search trigger */}
        <button
          onClick={onOpenSearch}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#11182A] hover:bg-[#172036] border border-[#273249] text-slate-400 hover:text-slate-200 text-xs transition-all w-36 sm:w-64 justify-between"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="truncate">Search decisions, evidence...</span>
          </span>
          <kbd className="hidden sm:inline-block font-mono text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded border border-slate-700">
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
            onClick={() => {
              setNotificationsOpen(!notificationsOpen);
              setUserDropdownOpen(false);
            }}
            className="p-2 rounded-xl bg-[#11182A] hover:bg-[#172036] border border-[#273249] text-slate-400 hover:text-white transition-colors relative"
            aria-label="Live Activity Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadNotificationCount > 0 ? (
              <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-cyan-500 text-black font-bold text-[9px] flex items-center justify-center font-mono">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            ) : (
              <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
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
            onClick={() => {
              setUserDropdownOpen(!userDropdownOpen);
              setNotificationsOpen(false);
            }}
            className="flex items-center gap-2 p-1 pl-2 rounded-xl bg-[#11182A] hover:bg-[#172036] border border-[#273249] transition-colors"
          >
            <div className="h-7 w-7 rounded-lg bg-gradient-to-tr from-violet-600 to-cyan-400 flex items-center justify-center text-white text-xs font-bold font-mono">
              AR
            </div>
            <div className="hidden xl:flex flex-col text-left pr-1">
              <span className="text-xs font-semibold text-slate-200 leading-tight">Alex Rivera</span>
              <span className="text-[10px] text-slate-400 leading-tight">Lead Architect</span>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 pr-0.5" />
          </button>

          {userDropdownOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#273249] bg-[#11182A] shadow-2xl p-2 text-xs space-y-1 z-50">
              <div className="p-2.5 border-b border-[#273249] space-y-0.5">
                <p className="font-semibold text-slate-200">Alex Rivera</p>
                <p className="text-[11px] text-slate-400">alex.rivera@causechain.internal</p>
                <span className="inline-block px-2 py-0.5 mt-1 rounded bg-violet-950 text-violet-300 font-mono text-[10px] border border-violet-800/40">
                  Architect (Admin)
                </span>
              </div>
              <Link
                href="/settings"
                onClick={() => setUserDropdownOpen(false)}
                className="flex items-center gap-2.5 p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#172036] transition-colors"
              >
                <User className="h-4 w-4 text-slate-400" />
                <span>Account & Credentials</span>
              </Link>
              <Link
                href="/projects"
                onClick={() => setUserDropdownOpen(false)}
                className="flex items-center gap-2.5 p-2 rounded-lg text-slate-300 hover:text-white hover:bg-[#172036] transition-colors"
              >
                <FolderGit2 className="h-4 w-4 text-slate-400" />
                <span>My Active Projects</span>
              </Link>
              <div className="pt-1 border-t border-[#273249]">
                <button
                  onClick={() => setUserDropdownOpen(false)}
                  className="w-full flex items-center gap-2.5 p-2 rounded-lg text-rose-400 hover:bg-rose-950/30 transition-colors text-left"
                >
                  <LogOut className="h-4 w-4" />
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
