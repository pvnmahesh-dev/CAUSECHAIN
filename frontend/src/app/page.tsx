import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import BackendConnectionStatus from '@/components/BackendConnectionStatus';
import { getDecisionStats, getEvidenceStats, DEMO_PROJECTS } from '@/data/mockData';

export const metadata: Metadata = {
  title: 'CAUSECHAIN — Forensic Decision Intelligence Workspace',
  description:
    'Reconstructing causal lineages, empirical evidence chains, and counterfactual trajectories across high-consequence technical systems.',
  openGraph: {
    title: 'CAUSECHAIN — The AI Decision Archaeologist',
    description:
      'Reconstructing causal lineages, empirical evidence chains, and counterfactual trajectories across high-consequence technical systems.',
    type: 'website',
  },
};
import {
  ArrowRight,
  LayoutDashboard,
  FolderGit2,
  GitPullRequestDraft,
  Network,
  Archive,
  Bot,
  History,
  GitFork,
  BarChart3,
  Terminal,
  Shield,
  Layers,
} from 'lucide-react';

export default function Home() {
  const subsystems = [
    {
      title: 'Forensic Inquest Case Board',
      category: 'Phase 03 // Telemetry',
      description: 'Active triage directives, portfolio health metrics, and high-risk contradiction alerts.',
      href: '/dashboard',
      icon: LayoutDashboard,
      code: 'SYS-01',
      stamp: 'ACTIVE TRIAGE',
    },
    {
      title: 'Bounded Context Registry',
      category: 'Phase 01 // Architecture',
      description: 'Isolate decision graphs, empirical quotas, and blast exposure ratings by domain boundary.',
      href: '/projects',
      icon: FolderGit2,
      code: 'SYS-02',
      stamp: `${DEMO_PROJECTS.length} BOUNDED DOMAINS`,
    },
    {
      title: 'Master Decision Docket',
      category: 'Phase 01 // Registry',
      description: 'Searchable ADR repository with cryptographic SHA-256 signatures, axioms, and rationale dossiers.',
      href: '/decisions',
      icon: GitPullRequestDraft,
      code: 'SYS-03',
      stamp: `${getDecisionStats().total} DOCKET RECORDS`,
    },
    {
      title: 'Causal Lineage & Blast Radius',
      category: 'Phase 03 // Visualizer',
      description: 'Orthogonal causal graph explorer with dynamic blast radius depth slider and node inspection.',
      href: '/graph',
      icon: Network,
      code: 'SYS-04',
      stamp: 'VECTOR GRAPH',
    },
    {
      title: 'Empirical Evidence Vault',
      category: 'Phase 02 // Custody',
      description: 'Chain-of-custody archive for benchmarks, telemetry captures, and post-mortem exhibits.',
      href: '/evidence',
      icon: Archive,
      code: 'SYS-05',
      stamp: `${getEvidenceStats().total} SPECIMENS`,
    },
    {
      title: 'AI Decision Council Inquest',
      category: 'Phase 02 // Deliberation',
      description: '4 autonomous forensic officers: Chronos, Veritas, Sentron, and Athena cross-examining ADRs.',
      href: '/ai-council',
      icon: Bot,
      code: 'SYS-06',
      stamp: 'GEMINI 2.5 RAG',
    },
    {
      title: 'Stratigraphic Time Machine',
      category: 'Phase 03 // Temporal',
      description: 'Vertical geological core sample timeline diffing rationale drift and superseded axioms.',
      href: '/time-machine',
      icon: History,
      code: 'SYS-07',
      stamp: 'GEOLOGICAL STRATA',
    },
    {
      title: 'What-If Counterfactual Lab',
      category: 'Phase 03 // Simulation',
      description: 'Interactive scenario branching sandbox evaluating cost delta, system friction, and blast impact.',
      href: '/what-if',
      icon: GitFork,
      code: 'SYS-08',
      stamp: 'FORK SIMULATOR',
    },
    {
      title: 'Causal Analytics & Telemetry',
      category: 'Phase 03 // Governance',
      description: 'Quantitative decision intelligence: contradiction velocity, evidence backing, and risk concentration.',
      href: '/analytics',
      icon: BarChart3,
      code: 'SYS-09',
      stamp: 'TELEMETRY PODS',
    },
  ];

  return (
    <div className="min-h-screen bg-[#0D0F14] text-[#F8FAFC] flex flex-col justify-between font-mono selection:bg-amber-400 selection:text-black">
      {/* Top Technical Header */}
      <header className="border-b border-[#262F3E] bg-[#131720] px-6 py-3.5 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 flex items-center justify-center font-bold text-xs">
            CC
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-wider text-white text-sm uppercase">CAUSECHAIN</span>
              <span className="text-[10px] text-amber-400 font-bold border border-amber-500/30 px-1.5 py-0.2 rounded-[2px] bg-amber-950/20">
                v3.4.1
              </span>
            </div>
            <p className="text-[10px] text-slate-400 hidden sm:block">
              THE AI DECISION ARCHAEOLOGIST // FORENSIC DECISION INTELLIGENCE WORKSPACE
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[10px] uppercase text-emerald-400 border border-emerald-500/30 bg-emerald-950/20 px-2 py-0.5 rounded-[2px] hidden md:inline-block">
            [ ENGINE: READY ]
          </span>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[2px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors"
          >
            <span>[ LAUNCH WORKSPACE ]</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* Main Terminal Body */}
      <main className="max-w-7xl mx-auto px-6 py-10 space-y-12 w-full">
        {/* Terminal Masthead */}
        <div className="p-6 rounded-[2px] bg-[#131720] border border-[#262F3E] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#262F3E]">
            <div className="flex items-center gap-2 text-xs text-amber-400 font-bold">
              <Terminal className="h-4 w-4" />
              <span>[ SYSTEM MASTHEAD // DECISION ARCHEOLOGY TERMINAL ]</span>
            </div>
            <span className="text-[10px] text-slate-500 uppercase">
              SPEC-ID: CC-ARCH-2026-X
            </span>
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight uppercase">
              Forensic Decision Intelligence Workspace
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 font-sans leading-relaxed max-w-4xl">
              Reconstructing causal lineages, empirical evidence chains, and counterfactual trajectories across high-consequence technical systems. Inspect latent contradictions before production failure occurs.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-2.5 text-xs">
            <Link
              href="/decisions"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[2px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-colors"
            >
              <span>[ 01 ENTER CAUSAL DOCKET ]</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <Link
              href="/ai-council"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[2px] bg-[#161B26] hover:bg-[#1A2230] text-amber-400 border border-amber-500/40 font-bold transition-colors"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>[ 02 ENTER INQUEST CHAMBER ]</span>
            </Link>

            <Link
              href="/graph"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[2px] bg-[#0D0F14] hover:bg-[#161B26] text-slate-300 border border-[#262F3E] transition-colors"
            >
              <Network className="h-3.5 w-3.5 text-amber-400" />
              <span>[ 03 LAUNCH BLAST RADIUS GRAPH ]</span>
            </Link>
          </div>
        </div>

        {/* 3 Primary Investigative Rails Banner */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 rounded-[2px] bg-[#131720] border border-[#262F3E] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-amber-400 font-bold uppercase">[ RAIL 01 ]</span>
              <Layers className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Docket &amp; Boundary Registry
            </h3>
            <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
              Cryptographically timestamped ADRs, bounded system sheets, and explicit axiomatic constraints.
            </p>
          </div>

          <div className="p-4 rounded-[2px] bg-[#131720] border border-[#262F3E] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-emerald-400 font-bold uppercase">[ RAIL 02 ]</span>
              <Shield className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Inquest &amp; Empirical Evidence
            </h3>
            <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
              Multi-agent cross-examination by 4 forensic officers grounded in SHA-256 verified evidentiary proof.
            </p>
          </div>

          <div className="p-4 rounded-[2px] bg-[#131720] border border-[#262F3E] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-cyan-400 font-bold uppercase">[ RAIL 03 ]</span>
              <History className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Temporal &amp; Counterfactual Lab
            </h3>
            <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
              Stratigraphic revision diffing, causal blast radius simulation, and branch impact exploration.
            </p>
          </div>
        </div>

        {/* 9 Core Subsystem Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#262F3E]">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              [ SUBSYSTEM MODULE REGISTRY // 09 SUBSYSTEMS ONLINE ]
            </h2>
            <span className="text-[10px] text-amber-400 font-bold">ALL SUBSYSTEMS PASSING AUDIT</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {subsystems.map((sub) => {
              const Icon = sub.icon;
              return (
                <Link
                  key={sub.href}
                  href={sub.href}
                  className="p-4 rounded-[2px] border border-[#262F3E] bg-[#131720] hover:border-amber-400 hover:bg-[#161B26] transition-colors flex flex-col justify-between group"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] flex items-center justify-center text-amber-400 group-hover:text-amber-300">
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-[10px] text-slate-500 font-bold">{sub.code}</span>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#0D0F14] text-amber-400 border border-[#262F3E] font-bold">
                        {sub.stamp}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase">{sub.category}</span>
                      <h3 className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">
                        {sub.title}
                      </h3>
                    </div>

                    <p className="text-[11px] text-slate-400 font-sans leading-relaxed">{sub.description}</p>
                  </div>

                  <div className="pt-3 border-t border-[#262F3E] mt-3 flex items-center justify-between text-[10px] text-amber-400 font-bold">
                    <span>[ ENGAGE SUBSYSTEM ]</span>
                    <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Backend Connection Check */}
        <div className="pt-4 border-t border-[#262F3E] space-y-3">
          <div className="text-center space-y-0.5">
            <h3 className="text-xs font-bold uppercase font-mono tracking-wider text-slate-400">
              [ REAL-TIME SYSTEM TELEMETRY &amp; API FOUNDATION ]
            </h3>
            <p className="text-[11px] text-slate-500 font-sans">
              Verifying live HTTP session and database connectivity with Express backend service.
            </p>
          </div>
          <BackendConnectionStatus />
        </div>
      </main>

      {/* Forensic Audit Footer */}
      <footer className="border-t border-[#262F3E] py-4 px-6 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 bg-[#131720]">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-300">CAUSECHAIN</span>
          <span>{'//'}</span>
          <span>THE AI DECISION ARCHAEOLOGIST &copy; 2026</span>
        </div>
        <div className="font-mono text-[10px] text-slate-500">
          CRYPTOGRAPHIC AUDIT SPEC v3.4.1 &bull; NEXT.JS APP ROUTER &bull; EXPRESS POSTGRESQL &bull; GEMINI 2.5
        </div>
      </footer>
    </div>
  );
}
