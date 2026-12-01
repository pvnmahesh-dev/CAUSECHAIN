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
import { Bot, Play } from 'lucide-react';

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
  const abortStreamRef = useRef<(() => void) | null>(null);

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

  const handleStartAnalysis = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setCurrentStep(0);
    setLiveReport(null);
    setLiveFindings([]);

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

  const selectedAgentFindings: LiveCouncilFinding[] = liveFindings.length > 0
    ? liveFindings.filter((f) => f.agentName === selectedAgent.id)
    : DEMO_COUNCIL_FINDINGS.filter((f) => f.agentRole === selectedAgent.id);

  return (
    <AppLayout>
      <div className="space-y-5 font-mono">
        {/* Telemetry / Live Status Strip */}
        {isLiveMode ? (
          <div className="p-3 rounded-[2px] border border-emerald-500/30 bg-emerald-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-emerald-300">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span>
                <strong>LIVE INQUEST ENGINE:</strong> Connected to official Google Gemini SDK orchestration engine with pgvector RAG.
              </span>
            </div>
            <button
              onClick={() => setIsLiveMode(false)}
              className="px-2.5 py-1 rounded-[2px] bg-[#131720] border border-[#262F3E] hover:border-amber-400 text-slate-300 hover:text-amber-300 font-mono text-[11px] transition-colors"
            >
              [ SWITCH TO DEMO MODE ]
            </button>
          </div>
        ) : (
          <div className="p-3 rounded-[2px] border border-amber-500/30 bg-amber-950/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
              <span>
                <strong>ARCHIVAL DEMO MODE:</strong> Operating with deterministic architectural demonstration data.
              </span>
            </div>
            {projects.length > 0 && (
              <button
                onClick={() => setIsLiveMode(true)}
                className="px-2.5 py-1 rounded-[2px] bg-[#161B26] border border-amber-600/40 text-amber-400 hover:bg-[#1A2230] hover:border-amber-400 font-mono text-[11px] transition-colors"
              >
                [ CONNECT LIVE WORKSPACES ]
              </button>
            )}
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[2px] bg-[#131720] border border-[#262F3E]">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 flex items-center justify-center shrink-0">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight uppercase">
                  AI Decision Council
                </h1>
                <span className="text-[10px] font-mono font-bold text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-[2px] bg-amber-950/20">
                  INQUEST BENCH
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                Autonomous Multi-Agent Cross-Examination &amp; Evidentiary Synthesis Chamber
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isLiveMode && (
              <select
                value={useLiveGemini ? 'live' : 'mock'}
                onChange={(e) => setUseLiveGemini(e.target.value === 'live')}
                className="px-2.5 py-1.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-slate-200 text-xs font-mono focus:outline-none focus:border-amber-400"
              >
                <option value="live">⚡ Live Gemini 3.1 Flash-Lite</option>
                <option value="mock">🧪 Calibrated Deterministic Mock</option>
              </select>
            )}
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="h-3.5 w-3.5" />}
              loading={isAnalyzing}
              onClick={handleStartAnalysis}
            >
              {isAnalyzing ? 'DELIBERATING INQUEST...' : 'TRIGGER MULTI-AGENT INQUEST'}
            </Button>
          </div>
        </div>

        {/* 4 Agent Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
        <div className="p-4 rounded-[2px] border border-[#262F3E] bg-[#131720] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {isLiveMode && projects.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-400 uppercase">[ WORKSPACE ]:</span>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="px-2.5 py-1.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-xs text-slate-200 focus:outline-none focus:border-amber-400 font-mono"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-400 uppercase">[ TARGET ADR ]:</span>
                <select
                  value={selectedDecisionId}
                  onChange={(e) => setSelectedDecisionId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-xs text-slate-200 focus:outline-none focus:border-amber-400 font-mono"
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

            <span className="text-[10px] font-mono text-slate-500 uppercase">
              [ CONTEXT WINDOW: 4M TOKENS // GEMINI 2.5 FLASH ]
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center bg-[#0D0F14] border border-[#262F3E] rounded-[2px] px-3 focus-within:border-amber-400">
              <span className="text-[11px] text-amber-400 font-bold mr-2 uppercase shrink-0">DIRECTIVE &gt;</span>
              <input
                type="text"
                value={analysisPrompt}
                onChange={(e) => setAnalysisPrompt(e.target.value)}
                placeholder="Specify target cross-examination mandate for the 4 inquest officers..."
                className="w-full py-2 bg-transparent text-xs text-slate-200 placeholder-slate-500 focus:outline-none font-mono"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleStartAnalysis}
              disabled={isAnalyzing}
            >
              APPLY MANDATE
            </Button>
          </div>
        </div>

        {/* Active Selected Agent Findings Detail */}
        <div className="p-4 rounded-[2px] border border-[#262F3E] bg-[#131720] space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-[#262F3E]">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                [ INQUEST DOSSIER: {selectedAgent.name.toUpperCase()} {'//'} {selectedAgent.title.toUpperCase()} ]
              </h3>
            </div>
            <span className="font-mono text-[11px] text-amber-400 font-bold">
              [ CONFIDENCE: {selectedAgent.confidenceScore}% ]
            </span>
          </div>

          <div className="space-y-2.5">
            {selectedAgentFindings.map((finding, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-100 font-sans">
                    {finding.headline || finding.keyInsight || finding.summary || 'Agent Finding'}
                  </h4>
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-300 font-bold">
                    {finding.type || selectedAgent.title}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed font-sans text-xs">
                  {finding.content || finding.evolutionAnalysis || finding.summary || finding.executiveRecommendation}
                </p>
                {finding.citations && finding.citations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#262F3E]/60 text-[10px] font-mono text-slate-400">
                    <span className="text-slate-500 uppercase">[ CORROBORATING CITATIONS ]:</span>
                    {finding.citations.map((c: string, cIdx: number) => (
                      <span
                        key={cIdx}
                        className="px-1.5 py-0.5 rounded-[2px] bg-[#161B26] text-amber-300 border border-[#262F3E]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Consolidated Synthesis Report Layout */}
        <ConsolidatedReport report={liveReport} />
      </div>
    </AppLayout>
  );
}
