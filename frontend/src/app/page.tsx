import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import BackendConnectionStatus from '@/components/BackendConnectionStatus';
import { CausechainBadgeTile, CausechainMark } from '@/components/common/CausechainLogo';
import { HomeMobileNav } from '@/components/layout/HomeMobileNav';
import { getDecisionStats, getEvidenceStats, DEMO_PROJECTS } from '@/data/mockData';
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
} from 'lucide-react';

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

export default function Home() {
  const decisionStats = getDecisionStats();
  const evidenceStats = getEvidenceStats();

  const subsystems = [
    {
      title: 'Forensic Inquest Case Board',
      category: 'Phase 03 telemetry',
      description: 'Active triage directives, portfolio health metrics, and high-risk contradiction alerts.',
      href: '/dashboard',
      icon: LayoutDashboard,
      code: 'SYS-01',
      stamp: 'Active triage',
    },
    {
      title: 'Bounded Context Registry',
      category: 'Phase 01 architecture',
      description: 'Isolate decision graphs, empirical quotas, and blast exposure ratings by domain boundary.',
      href: '/projects',
      icon: FolderGit2,
      code: 'SYS-02',
      stamp: `${DEMO_PROJECTS.length} bounded domains`,
    },
    {
      title: 'Master Decision Docket',
      category: 'Phase 01 registry',
      description: 'Searchable ADR repository with cryptographic SHA-256 signatures, axioms, and rationale dossiers.',
      href: '/decisions',
      icon: GitPullRequestDraft,
      code: 'SYS-03',
      stamp: `${decisionStats.total} docket records`,
    },
    {
      title: 'Causal Lineage & Blast Radius',
      category: 'Phase 03 visualizer',
      description: 'Orthogonal causal graph explorer with dynamic blast radius depth slider and node inspection.',
      href: '/graph',
      icon: Network,
      code: 'SYS-04',
      stamp: 'Vector graph',
    },
    {
      title: 'Empirical Evidence Vault',
      category: 'Phase 02 custody',
      description: 'Chain-of-custody archive for benchmarks, telemetry captures, and post-mortem exhibits.',
      href: '/evidence',
      icon: Archive,
      code: 'SYS-05',
      stamp: `${evidenceStats.total} specimens`,
    },
    {
      title: 'AI Decision Council Inquest',
      category: 'Phase 02 deliberation',
      description: '4 autonomous forensic officers: Chronos, Veritas, Sentron, and Athena cross-examining ADRs.',
      href: '/ai-council',
      icon: Bot,
      code: 'SYS-06',
      stamp: 'Gemini 2.5 RAG',
    },
    {
      title: 'Stratigraphic Time Machine',
      category: 'Phase 03 temporal',
      description: 'Vertical geological core sample timeline diffing rationale drift and superseded axioms.',
      href: '/time-machine',
      icon: History,
      code: 'SYS-07',
      stamp: 'Geological strata',
    },
    {
      title: 'What-If Counterfactual Lab',
      category: 'Phase 03 simulation',
      description: 'Interactive scenario branching sandbox evaluating cost delta, system friction, and blast impact.',
      href: '/what-if',
      icon: GitFork,
      code: 'SYS-08',
      stamp: 'Fork simulator',
    },
    {
      title: 'Causal Analytics & Telemetry',
      category: 'Phase 03 governance',
      description: 'Quantitative decision intelligence: contradiction velocity, evidence backing, and risk concentration.',
      href: '/analytics',
      icon: BarChart3,
      code: 'SYS-09',
      stamp: 'Telemetry pods',
    },
  ];

  const scoreStats = [
    {
      value: DEMO_PROJECTS.length,
      label: 'Bounded domains',
      tone: 'text-accent',
    },
    {
      value: decisionStats.total,
      label: 'Docket records',
      tone: 'text-accent-2',
    },
    {
      value: evidenceStats.total,
      label: 'Evidence specimens',
      tone: 'text-accent',
    },
    {
      value: subsystems.length,
      label: 'Forensic modules',
      tone: 'text-accent-2',
    },
  ];

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col font-body selection:bg-accent selection:text-accent-ink">
      {/* Primary Single-Line Arcade Header */}
      <header className="sticky top-0 z-[var(--z-sticky-nav)] border-b-2 border-rule bg-paper-2">
        <div className="container h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <HomeMobileNav />
            <Link
              href="/"
              aria-label="Go to CAUSECHAIN home"
              className="group flex items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <CausechainBadgeTile size="sm" className="sm:h-8 sm:w-8" hoverLift />
              <span className="font-display text-xs sm:text-base text-ink leading-none whitespace-nowrap">
                CAUSECHAIN
              </span>
            </Link>
          </div>

          <nav
            aria-label="Primary destinations"
            className="hidden md:flex items-center gap-3.5 lg:gap-6 text-xs lg:text-sm font-bold text-ink-2"
          >
            <Link
              href="/decisions"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-transparent hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Docket
            </Link>
            <Link
              href="/evidence"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-transparent hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Evidence
            </Link>
            <Link
              href="/ai-council"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-transparent hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              AI Council
            </Link>
            <Link
              href="/dashboard"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-transparent hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Dashboard
            </Link>
            <Link
              href="/decisions"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-transparent hover:decoration-accent-2 transition-colors duration-[var(--dur-micro)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Decisions
            </Link>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/login"
              className="arcade-btn min-h-[44px] px-3.5 py-1.5 text-sm sm:text-base whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="arcade-btn-secondary min-h-[44px] px-2.5 sm:px-4 py-1.5 text-xs sm:text-sm whitespace-nowrap"
            >
              <span>Launch workspace</span>
              <ArrowRight className="h-3.5 w-3.5 text-accent-2 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Stage: Fits within 1280x800 and 1440x900 fold */}
        <section
          aria-labelledby="hero-heading"
          className="py-10 sm:py-14 lg:py-16"
        >
          <div className="container space-y-8 lg:space-y-10">
            <div className="max-w-4xl space-y-5">
              <h1
                id="hero-heading"
                className="arcade-rgb-split text-ink text-[clamp(2.25rem,5vw,4rem)] leading-[1.02] max-w-[18ch]"
              >
                <span className="block">TRACE EVERY CAUSE</span>
                <span className="block">VERIFY EVERY PROOF</span>
              </h1>

              <p className="text-base sm:text-lg text-ink-2 max-w-[58ch] leading-[1.6]">
                Reconstruct causal lineages, verify evidence custody, and expose architectural contradictions early.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <Link
                  href="/dashboard"
                  className="arcade-btn min-h-[48px] px-5 py-2.5 text-sm sm:text-base whitespace-nowrap"
                >
                  <span>Enter inquest board</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>

                <Link
                  href="/decisions"
                  className="arcade-btn-secondary min-h-[48px] px-5 py-2.5 text-sm sm:text-base whitespace-nowrap"
                >
                  <span>Inspect causal docket</span>
                </Link>

                <div className="flex flex-wrap items-center gap-5 text-sm font-bold pt-1 sm:pt-0">
                  <Link
                    href="/ai-council"
                    className="min-h-[44px] inline-flex items-center text-ink underline decoration-2 underline-offset-4 decoration-accent-2 hover:text-accent whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    Open AI council
                  </Link>
                  <Link
                    href="/graph"
                    className="min-h-[44px] inline-flex items-center text-ink underline decoration-2 underline-offset-4 decoration-accent-2 hover:text-accent whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    Launch blast radius graph
                  </Link>
                </div>
              </div>
            </div>

            {/* Arcade Score-Line Strip */}
            <div className="arcade-well arcade-crt-grille arcade-enter bg-paper-2 overflow-hidden">
              <dl className="arcade-stagger relative z-10 grid grid-cols-2 lg:grid-cols-4">
                {scoreStats.map((stat, idx) => {
                  const borderClasses =
                    idx === 1
                      ? 'border-l-2 border-rule'
                      : idx === 2
                        ? 'border-t-2 lg:border-t-0 lg:border-l-2 border-rule'
                        : idx === 3
                          ? 'border-t-2 border-l-2 lg:border-t-0 border-rule'
                          : '';
                  return (
                    <div
                      key={stat.label}
                      className={`p-5 sm:p-6 flex flex-col justify-between gap-2 ${borderClasses}`}
                    >
                      <dd
                        className={`arcade-figure text-[40px] sm:text-[44px] lg:text-[48px] leading-none ${stat.tone}`}
                      >
                        {stat.value}
                      </dd>
                      <dt className="text-sm font-bold text-ink-2">
                        {stat.label}
                      </dt>
                    </div>
                  );
                })}
              </dl>
            </div>
          </div>
        </section>

        {/* Section 2: Two-Player Investigative Architecture Comparison */}
        <section
          aria-labelledby="capabilities-heading"
          className="bg-paper-2 border-y-2 border-rule py-14 sm:py-20 lg:py-28"
        >
          <div className="container space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b-2 border-rule">
              <div className="space-y-2">
                <h2
                  id="capabilities-heading"
                  className="text-2xl sm:text-[2.5rem] font-black tracking-[-0.02em] leading-[1.05] text-ink"
                >
                  Two forensic engines on one ledger
                </h2>
                <p className="text-base text-ink-2 max-w-[58ch]">
                  Deterministic evidence custody pairs with multi-agent reasoning so every architectural claim holds under scrutiny.
                </p>
              </div>
              <Link
                href="/projects"
                className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-bold text-ink underline decoration-2 underline-offset-4 decoration-accent-2 hover:text-accent whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <span>Browse bounded domains</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              {/* Player 1: Ember */}
              <div className="arcade-well bg-paper border-t-4 border-t-accent p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-sm font-bold text-accent">
                    Rail 01 &amp; 02 custody
                  </p>
                  <h3 className="text-xl font-black text-ink">
                    Docket &amp; empirical proof
                  </h3>
                  <p className="text-base text-ink-2">
                    Anchor technical decisions in immutable records backed by verifiable production artifacts.
                  </p>
                </div>

                <ul className="divide-y divide-rule border-t border-rule text-sm text-ink-2">
                  <li className="py-3">
                    Cryptographically timestamped ADRs with explicit axiomatic assumptions
                  </li>
                  <li className="py-3">
                    Bounded context isolation across domain registries and quotas
                  </li>
                  <li className="py-3">
                    SHA-256 chain of custody linking benchmarks and post-mortem exhibits
                  </li>
                </ul>
              </div>

              {/* Player 2: Acid */}
              <div className="arcade-well bg-paper border-t-4 border-t-accent-2 p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <p className="text-sm font-bold text-accent-2">
                    Rail 02 &amp; 03 deliberation
                  </p>
                  <h3 className="text-xl font-black text-ink">
                    AI council &amp; counterfactual simulation
                  </h3>
                  <p className="text-base text-ink-2">
                    Stress-test assumptions across time before schema or topology changes reach production.
                  </p>
                </div>

                <ul className="divide-y divide-rule border-t border-rule text-sm text-ink-2">
                  <li className="py-3">
                    Cross-examination by four officers: Chronos, Veritas, Sentron, and Athena
                  </li>
                  <li className="py-3">
                    Orthogonal blast radius lineage inspection across upstream and downstream ADRs
                  </li>
                  <li className="py-3">
                    Stratigraphic revision diffs and branched counterfactual What-If scenarios
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Arcade Subsystem Menu Index (All 9 Subsystem Routes Preserved) */}
        <section
          aria-labelledby="subsystems-heading"
          className="bg-paper py-16 sm:py-24 lg:py-32"
        >
          <div className="container space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b-2 border-rule">
              <div className="space-y-2">
                <h2
                  id="subsystems-heading"
                  className="text-2xl sm:text-[2.5rem] font-black tracking-[-0.02em] leading-[1.05] text-ink"
                >
                  Subsystem module directory
                </h2>
                <p className="text-base text-ink-2 max-w-[58ch]">
                  Nine specialized investigative modules connected to the same causal decision graph.
                </p>
              </div>
              <span className="text-sm font-bold text-accent-2 whitespace-nowrap">
                {subsystems.length} modules online
              </span>
            </div>

            <div className="arcade-well overflow-hidden divide-y divide-rule">
              {subsystems.map((sub) => {
                const Icon = sub.icon;
                return (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    className="arcade-cursor-row group flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 sm:px-6 py-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                  >
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <Icon
                        className="h-5 w-5 text-accent group-hover:text-accent-ink shrink-0 mt-0.5 sm:mt-0"
                        aria-hidden="true"
                      />
                      <span className="font-mono text-xs font-bold text-ink-2 group-hover:text-accent-ink bg-paper group-hover:bg-transparent px-2 py-1 border border-rule group-hover:border-accent-ink/40 rounded-none shrink-0">
                        {sub.code}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base sm:text-lg font-black text-ink group-hover:text-accent-ink">
                            {sub.title}
                          </h3>
                          <span className="text-xs font-bold text-muted group-hover:text-accent-ink/80">
                            {sub.category}
                          </span>
                        </div>
                        <p className="text-sm text-ink-2 group-hover:text-accent-ink/90 mt-1">
                          {sub.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0 pl-8 sm:pl-0">
                      <span className="text-xs font-bold px-2 py-1 rounded-none bg-paper border border-rule text-accent-2 group-hover:bg-accent-ink group-hover:text-accent-2 group-hover:border-accent-ink whitespace-nowrap">
                        {sub.stamp}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-accent group-hover:text-accent-ink whitespace-nowrap">
                        <span>Open module</span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 4: Live Backend Gateway Telemetry */}
        <section
          aria-labelledby="telemetry-heading"
          className="bg-paper-2 border-t-2 border-rule py-14 sm:py-20 lg:py-24"
        >
          <div className="container grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <h2
                id="telemetry-heading"
                className="text-2xl sm:text-[2.5rem] font-black tracking-[-0.02em] leading-[1.05] text-ink"
              >
                Real-time gateway telemetry
              </h2>
              <p className="text-base text-ink-2 max-w-[48ch]">
                Verifies live HTTP connectivity and database status with the Express backend service before an inquest session begins.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-5 text-sm font-bold">
                <Link
                  href="/register"
                  className="min-h-[44px] inline-flex items-center text-ink underline decoration-2 underline-offset-4 decoration-accent-2 hover:text-accent whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  Create architect account
                </Link>
                <Link
                  href="/settings"
                  className="min-h-[44px] inline-flex items-center text-ink underline decoration-2 underline-offset-4 decoration-accent-2 hover:text-accent whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  Workspace governance
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 min-w-0">
              <BackendConnectionStatus />
            </div>
          </div>
        </section>
      </main>

      {/* Arcade Landing Footer */}
      <footer className="border-t-2 border-rule bg-paper py-8">
        <div className="container flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-sm text-ink-2">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              aria-label="Go to CAUSECHAIN home"
              className="inline-flex items-center gap-2 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <CausechainMark className="w-5 h-3.5 shrink-0" />
              <span className="font-display text-sm text-ink">CAUSECHAIN</span>
            </Link>
            <span className="border-l border-rule pl-3 font-bold text-accent">
              The AI decision archaeologist
            </span>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-5 font-bold text-ink-2"
          >
            <Link
              href="/dashboard"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Dashboard
            </Link>
            <Link
              href="/decisions"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Decisions
            </Link>
            <Link
              href="/evidence"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Evidence
            </Link>
            <Link
              href="/ai-council"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              AI Council
            </Link>
            <Link
              href="/login"
              className="hover:text-accent-2 underline decoration-2 underline-offset-4 decoration-rule hover:decoration-accent-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
