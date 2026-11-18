import React from 'react';
import Link from 'next/link';
import BackendConnectionStatus from '@/components/BackendConnectionStatus';
import { getDecisionStats, getEvidenceStats, DEMO_PROJECTS } from '@/data/mockData';
import {
  ArrowRight,
  Sparkles,
  LayoutDashboard,
  FolderGit2,
  GitPullRequestDraft,
  Network,
  Archive,
  Bot,
  History,
  GitFork,
  BarChart3,
} from 'lucide-react';

export default function Home() {
  const features = [
    {
      title: 'Decision Intelligence Dashboard',
      description: 'Comprehensive activity velocity, active assumptions, and risk monitors.',
      href: '/dashboard',
      icon: LayoutDashboard,
      badge: 'Core',
    },
    {
      title: 'Architectural Workspaces',
      description: 'Isolate decision graphs and forensic records by bounded service domains.',
      href: '/projects',
      icon: FolderGit2,
      badge: `${DEMO_PROJECTS.length} Active`,
    },
    {
      title: 'Architectural Decision Records',
      description: 'Detailed rationale, active assumptions, rejected alternatives, and outcomes.',
      href: '/decisions',
      icon: GitPullRequestDraft,
      badge: `${getDecisionStats().total} Records`,
    },
    {
      title: 'Relationship Graph Explorer',
      description: 'Interactive visualization of causality, empirical proof, and contradiction vectors.',
      href: '/graph',
      icon: Network,
      badge: 'Visualizer',
    },
    {
      title: 'Evidence Vault',
      description: 'Ingest benchmarks, telemetry logs, and compliance post-mortems.',
      href: '/evidence',
      icon: Archive,
      badge: `${getEvidenceStats().total} Artifacts`,
    },
    {
      title: 'AI Decision Council',
      description: '4 specialized autonomous agents: Historian, Evidence Analyst, Risk Analyst, Strategist.',
      href: '/ai-council',
      icon: Bot,
      badge: 'Signature',
    },
    {
      title: 'Decision Time Machine',
      description: 'Immutable revision history and diffing between historical rationale versions.',
      href: '/time-machine',
      icon: History,
      badge: 'Forensic',
    },
    {
      title: 'What-If Counterfactual Lab',
      description: 'Branch alternative architectural decisions and simulate projected impacts.',
      href: '/what-if',
      icon: GitFork,
      badge: 'Simulation',
    },
    {
      title: 'Quantitative Analytics',
      description: 'Portfolio review velocity, verification percentages, and risk distributions.',
      href: '/analytics',
      icon: BarChart3,
      badge: 'Telemetry',
    },
  ];

  return (
    <div className="min-h-screen bg-[#080B16] text-[#F8FAFC] flex flex-col justify-between selection:bg-cyan-500 selection:text-black">
      {/* Top Navbar */}
      <header className="border-b border-[#273249]/80 bg-[#080B16]/80 backdrop-blur-md sticky top-0 z-30 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 p-0.5 flex items-center justify-center font-mono font-bold text-white text-sm shadow-md shadow-violet-950/50">
            CC
          </div>
          <div>
            <span className="font-extrabold tracking-tight text-white text-base">CAUSECHAIN</span>
            <span className="hidden sm:inline-block ml-2 text-[10px] font-mono text-cyan-400 uppercase tracking-widest">
              The AI Decision Archaeologist
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 px-3 py-1 rounded-full border border-[#273249] bg-[#11182A]">
            Phase 2: Complete UI/UX
          </span>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors shadow-lg shadow-cyan-950/40"
          >
            <span>Launch Platform</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="max-w-6xl mx-auto px-6 py-12 sm:py-16 space-y-16">
        <div className="text-center space-y-6 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#11182A] border border-cyan-800/60 text-cyan-300 text-xs font-mono">
            <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
            <span>Autonomous Multi-Agent Decision Intelligence</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-white leading-tight">
            Every decision has a reason. <br />
            <span className="bg-gradient-to-r from-cyan-400 via-indigo-300 to-violet-400 bg-clip-text text-transparent">
              Every reason has evidence.
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-400 leading-relaxed font-light">
            Every consequence has a history. CAUSECHAIN reconstructs the causality behind technical decisions, detects latent contradictions, and simulates alternative scenarios before production failure.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-bold text-sm shadow-xl shadow-violet-950/50 border border-violet-400/30 transition-all hover:scale-[1.02]"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Open Decision Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href="/ai-council"
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-[#11182A] hover:bg-[#172036] text-cyan-300 hover:text-cyan-200 border border-[#273249] font-semibold text-sm transition-colors"
            >
              <Bot className="h-4 w-4 text-cyan-400" />
              <span>Explore AI Council</span>
            </Link>
          </div>
        </div>

        {/* 9 Core Capabilities Matrix */}
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#273249]/80">
            <h2 className="text-sm font-bold uppercase tracking-wider font-mono text-slate-300">
              Architectural Intelligence Suite
            </h2>
            <span className="text-xs font-mono text-cyan-400">9 Enterprise Modules Active</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <Link
                  key={feat.href}
                  href={feat.href}
                  className="p-5 rounded-2xl border border-[#273249] bg-[#11182A] hover:border-slate-500 hover:bg-[#141C32] transition-all duration-200 flex flex-col justify-between group shadow-md"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="h-9 w-9 rounded-xl bg-[#172036] border border-[#273249] flex items-center justify-center text-cyan-400 group-hover:text-cyan-300 transition-colors">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#0D1222] text-slate-400 border border-[#273249]">
                        {feat.badge}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition-colors">
                      {feat.title}
                    </h3>

                    <p className="text-xs text-slate-400 leading-relaxed">{feat.description}</p>
                  </div>

                  <div className="pt-4 border-t border-[#273249]/50 mt-4 flex items-center justify-between text-xs text-cyan-400 font-semibold group-hover:translate-x-1 transition-transform">
                    <span>Explore Module</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Phase 1 Backend Connection Check (Preserved) */}
        <div className="pt-6 border-t border-[#273249]/80 space-y-4">
          <div className="text-center space-y-1">
            <h3 className="text-xs font-bold uppercase font-mono tracking-wider text-slate-400">
              Phase 1 Backend Foundation Status
            </h3>
            <p className="text-xs text-slate-500">
              Verifying real-time HTTP connectivity with Express backend API.
            </p>
          </div>
          <BackendConnectionStatus />
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#273249] py-6 px-8 text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#080B16]">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-300">CAUSECHAIN</span>
          <span>&bull;</span>
          <span>The AI Decision Archaeologist &copy; 2026</span>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          Next.js App Router &bull; Express TypeScript &bull; Antigravity IDE
        </div>
      </footer>
    </div>
  );
}
