'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { AgentCard } from '@/components/ai/AgentCard';
import { CouncilExecutionTimeline } from '@/components/ai/CouncilExecutionTimeline';
import { ConsolidatedReport, ConsolidatedReportProps } from '@/components/ai/ConsolidatedReport';
import { Button } from '@/components/common/Button';
import { DEMO_AGENTS, DEMO_DECISIONS, DEMO_COUNCIL_FINDINGS } from '@/data/mockData';
import { AIAgent, Project, Decision } from '@/types';
import {
  fetchProjects,
  fetchDecisionsByProject,
  deliberateAICouncilStream,
  CouncilSseStreamEvent,
} from '@/services/api';
import { Play } from 'lucide-react';

interface LiveCouncilFinding {
  agentRole?: string;
  agentName?: string;
  headline?: string;
  keyInsight?: string;
  summary?: string;
  type?: string;
  content?: string;
  evolutionAnalysis?: string;
  executiveRecommendation?: string;
  citations?: string[];
}

export default function AICouncilPage() {
  const [agents] = useState<AIAgent[]>(DEMO_AGENTS);
  const [selectedAgent, setSelectedAgent] = useState<AIAgent>(DEMO_AGENTS[0]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string>('dec-1');
  const [analysisPrompt, setAnalysisPrompt] = useState(
    'Audit cross-border compliance constraints and benchmark methodology for PostgreSQL pgvector adoption.'
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [currentStep, setCurrentStep] = useState(4); // Default to completed demonstration state
  const [isLiveMode, setIsLiveMode] = useState(false);
  const [useLiveGemini, setUseLiveGemini] = useState(true);
  const [liveReport, setLiveReport] = useState<ConsolidatedReportProps['report']>(null);
  const [liveFindings, setLiveFindings] = useState<LiveCouncilFinding[]>([]);
  const [streamError, setStreamError] = useState<string | null>(null);
  const abortStreamRef = useRef<(() => void) | null>(null);

  // Clean up active SSE stream on unmount
  useEffect(() => {
    return () => {
      abortStreamRef.current?.();
    };
  }, []);

  // Load projects on mount
  useEffect(() => {
    fetchProjects()
      .then((projs) => {
        if (projs && projs.length > 0) {
          setProjects(projs);
          setSelectedProjectId(projs[0].id);
          setIsLiveMode(true);
        }
      })
      .catch(() => {
        // Fall back to demo mode silently if unauthenticated or offline
        setIsLiveMode(false);
      });
  }, []);

  // Load decisions when project changes
  useEffect(() => {
    if (selectedProjectId) {
      fetchDecisionsByProject(selectedProjectId)
        .then((res) => {
          if (res.decisions && res.decisions.length > 0) {
            setDecisions(res.decisions);
            setSelectedDecisionId(res.decisions[0].id);
          } else {
            setDecisions([]);
          }
        })
        .catch(() => {
          setDecisions([]);
        });
    }
  }, [selectedProjectId]);

  const runSimulatedDeliberation = () => {
    const stepInterval = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= 3) {
          clearInterval(stepInterval);
          setIsAnalyzing(false);
          return 4;
        }
        return prev + 1;
      });
    }, 700);
  };

  const handleStartAnalysis = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setCurrentStep(0);
    setLiveReport(null);
    setLiveFindings([]);
    setStreamError(null);

    if (isLiveMode && selectedProjectId && selectedDecisionId && !selectedDecisionId.startsWith('dec-')) {
      // Real SSE Stream
      abortStreamRef.current?.();
      try {
        const cleanup = await deliberateAICouncilStream(
          selectedProjectId,
          selectedDecisionId,
          (event: CouncilSseStreamEvent) => {
            const eventData =
              typeof event.data === 'object' && event.data !== null
                ? (event.data as {
                    agent?: string;
                    findings?: LiveCouncilFinding;
                    report?: ConsolidatedReportProps['report'];
                    message?: string;
                  })
                : undefined;

            if (event.type === 'agent_start') {
              const agentName = eventData?.agent;
              if (agentName === 'chronos') setCurrentStep(0);
              else if (agentName === 'veritas') setCurrentStep(1);
              else if (agentName === 'sentron') setCurrentStep(2);
              else if (agentName === 'athena') setCurrentStep(3);
            } else if (event.type === 'agent_complete') {
              const findings = eventData?.findings;
              if (findings) {
                setLiveFindings((prev) => [...prev, findings]);
              }
            } else if (event.type === 'synthesis_complete') {
              setCurrentStep(4);
              if (eventData?.report) {
                setLiveReport(eventData.report);
              }
              setIsAnalyzing(false);
            } else if (event.type === 'council_complete') {
              setIsAnalyzing(false);
            } else if (event.type === 'error') {
              setStreamError(eventData?.message || 'Council deliberation stream reported an error.');
              setIsAnalyzing(false);
            }
          },
          { mock: !useLiveGemini }
        );
        abortStreamRef.current = cleanup;
      } catch {
        runSimulatedDeliberation();
      }
    } else {
      runSimulatedDeliberation();
    }
  };

  const selectedAgentFindings: LiveCouncilFinding[] =
    liveFindings.length > 0
      ? liveFindings.filter((f) => f.agentName === selectedAgent.id)
      : DEMO_COUNCIL_FINDINGS.filter((f) => f.agentRole === selectedAgent.id);

  return (
    <AppLayout>
      <div className="space-y-5 font-body">
        {/* Telemetry / Live Status Strip */}
        {isLiveMode ? (
          <div
            role="status"
            className="arcade-well px-4 py-2.5 border-2 border-accent-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-ink-2"
          >
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent-2 shrink-0" />
              <span>
                <strong className="text-accent-2">Live inquest engine:</strong> Connected to Google Gemini SDK orchestration engine with pgvector RAG.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsLiveMode(false)}
              className="min-h-[32px] px-2.5 py-1 rounded-none bg-paper border-2 border-rule hover:border-accent-2 text-ink hover:text-accent-2 font-bold text-xs whitespace-nowrap focus-visible:outline-2 focus-visible:outline-focus"
            >
              Switch to demo mode
            </button>
          </div>
        ) : (
          <div
            role="status"
            className="arcade-well px-4 py-2.5 border-2 border-rule flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-ink-2"
          >
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent shrink-0" />
              <span>
                <strong className="text-accent">Archival demo mode:</strong> Operating with deterministic architectural demonstration data.
              </span>
            </div>
            {projects.length > 0 && (
              <button
                type="button"
                onClick={() => setIsLiveMode(true)}
                className="min-h-[32px] px-2.5 py-1 rounded-none bg-paper border-2 border-accent text-accent hover:border-accent-2 hover:text-accent-2 font-bold text-xs whitespace-nowrap focus-visible:outline-2 focus-visible:outline-focus"
              >
                Connect live workspaces
              </button>
            )}
          </div>
        )}

        {/* Arcade Council Masthead */}
        <section
          aria-labelledby="council-heading"
          className="arcade-well arcade-crt-grille p-4 sm:p-5 bg-paper-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <div className="flex flex-wrap items-baseline gap-3">
              <h1
                id="council-heading"
                className="arcade-rgb-split text-2xl sm:text-[2.074rem] leading-[1.02] text-ink"
              >
                AI Decision Council
              </h1>
              <span className="text-xs font-bold px-2 py-0.5 rounded-none bg-paper border border-rule text-accent-2 whitespace-nowrap">
                Inquest bench
              </span>
            </div>
            <p className="text-sm text-ink-2 mt-1.5 max-w-2xl">
              Autonomous multi-agent cross-examination and evidentiary synthesis chamber.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
            {isLiveMode && (
              <select
                aria-label="Inquest execution engine"
                value={useLiveGemini ? 'live' : 'mock'}
                onChange={(e) => setUseLiveGemini(e.target.value === 'live')}
                className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
              >
                <option value="live">Live Gemini 3.1 Flash-Lite</option>
                <option value="mock">Calibrated Deterministic Mock</option>
              </select>
            )}
            <Button
              variant="primary"
              size="sm"
              className="min-h-[36px]"
              icon={<Play className="h-3.5 w-3.5" />}
              loading={isAnalyzing}
              onClick={handleStartAnalysis}
            >
              {isAnalyzing ? 'Deliberating Inquest…' : 'Trigger Multi-Agent Inquest'}
            </Button>
          </div>
        </section>

        {streamError && (
          <div
            role="alert"
            className="arcade-well p-3 border-2 border-crt-r text-crt-r text-xs font-bold"
          >
            {streamError}
          </div>
        )}

        {/* 4 Agent Cards Grid */}
        <div className="arcade-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              isSelected={selectedAgent.id === agent.id}
              onSelect={() => setSelectedAgent(agent)}
              isAnalyzing={isAnalyzing}
            />
          ))}
        </div>

        {/* Execution Timeline */}
        <CouncilExecutionTimeline isAnalyzing={isAnalyzing} currentStep={currentStep} />

        {/* Interactive Query / Decision Selector Bar */}
        <div className="arcade-well p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {isLiveMode && projects.length > 0 && (
                <div className="flex items-center gap-2">
                  <label htmlFor="council-project-select" className="text-xs font-bold text-ink-2 whitespace-nowrap">
                    Workspace:
                  </label>
                  <select
                    id="council-project-select"
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <label htmlFor="council-decision-select" className="text-xs font-bold text-ink-2 whitespace-nowrap">
                  Target ADR:
                </label>
                <select
                  id="council-decision-select"
                  value={selectedDecisionId}
                  onChange={(e) => setSelectedDecisionId(e.target.value)}
                  className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink max-w-full sm:max-w-md"
                >
                  {isLiveMode && decisions.length > 0
                    ? decisions.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} - {d.title}
                        </option>
                      ))
                    : DEMO_DECISIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} - {d.title}
                        </option>
                      ))}
                </select>
              </div>
            </div>

            <span className="text-xs text-muted font-bold whitespace-nowrap">
              Context window: 4M tokens (Gemini 2.5 Flash)
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2.5 arcade-input px-3 min-h-[38px]">
              <label htmlFor="council-directive-input" className="text-xs text-accent font-bold shrink-0">
                Directive:
              </label>
              <input
                id="council-directive-input"
                type="text"
                value={analysisPrompt}
                onChange={(e) => setAnalysisPrompt(e.target.value)}
                placeholder="Specify target cross-examination mandate for the 4 inquest officers…"
                className="w-full py-1.5 bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="min-h-[38px] shrink-0"
              onClick={handleStartAnalysis}
              disabled={isAnalyzing}
            >
              Apply Mandate
            </Button>
          </div>
        </div>

        {/* Active Selected Agent Findings Detail */}
        <section
          key={selectedAgent.id}
          aria-label="Selected officer inquest dossier"
          className="arcade-well arcade-tab-panel overflow-hidden"
        >
          <div className="arcade-crt-grille px-4 py-3 border-b-2 border-rule bg-paper-3 flex flex-wrap items-center justify-between gap-2">
            <div className="relative z-10 flex items-center gap-2.5 min-w-0">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent shrink-0" />
              <h2 className="text-sm font-black text-ink truncate">
                Inquest dossier: {selectedAgent.name} ({selectedAgent.title})
              </h2>
            </div>
            <span className="relative z-10 text-xs text-accent-2 font-bold num px-2 py-0.5 rounded-none bg-paper border border-accent-2">
              Confidence: {selectedAgent.confidenceScore}%
            </span>
          </div>

          <div className="p-4 divide-y divide-rule bg-paper-2">
            {selectedAgentFindings.length > 0 ? (
              selectedAgentFindings.map((finding, idx) => (
                <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-ink">
                      {finding.headline || finding.keyInsight || finding.summary || 'Agent Finding'}
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded-none bg-paper border border-rule text-accent font-bold">
                      {finding.type || selectedAgent.title}
                    </span>
                  </div>
                  <p className="text-ink-2 leading-relaxed text-sm">
                    {finding.content ||
                      finding.evolutionAnalysis ||
                      finding.summary ||
                      finding.executiveRecommendation}
                  </p>
                  {finding.citations && finding.citations.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1.5 text-xs">
                      <span className="text-muted font-bold">Corroborating citations:</span>
                      {finding.citations.map((c: string, cIdx: number) => (
                        <span
                          key={cIdx}
                          className="px-2 py-0.5 rounded-none bg-paper text-accent-2 font-mono font-bold border border-rule"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-muted text-xs">
                No individual officer findings logged yet for this selection.
              </div>
            )}
          </div>
        </section>

        {/* Consolidated Synthesis Report Layout */}
        <ConsolidatedReport report={liveReport} />
      </div>
    </AppLayout>
  );
}
