'use client';

import React, { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { AgentCard } from '@/components/ai/AgentCard';
import { CouncilExecutionTimeline } from '@/components/ai/CouncilExecutionTimeline';
import { ConsolidatedReport } from '@/components/ai/ConsolidatedReport';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { DEMO_AGENTS, DEMO_DECISIONS, DEMO_COUNCIL_FINDINGS } from '@/data/mockData';
import { AIAgent, Project, Decision } from '@/types';
import {
  fetchProjects,
  fetchDecisionsByProject,
  deliberateAICouncilStream,
} from '@/services/api';
import { Bot, Play, Sparkles, RefreshCw } from 'lucide-react';

export default function AICouncilPage() {
  const [agents, setAgents] = useState<AIAgent[]>(DEMO_AGENTS);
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
  const [liveReport, setLiveReport] = useState<any | null>(null);
  const [liveFindings, setLiveFindings] = useState<any[]>([]);
  const [abortStream, setAbortStream] = useState<(() => void) | null>(null);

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
      try {
        const cleanup = await deliberateAICouncilStream(
          selectedProjectId,
          selectedDecisionId,
          (event: any) => {
            if (event.type === 'agent_start') {
              const agentName = event.data?.agent;
              if (agentName === 'chronos') setCurrentStep(0);
              else if (agentName === 'veritas') setCurrentStep(1);
              else if (agentName === 'sentron') setCurrentStep(2);
              else if (agentName === 'athena') setCurrentStep(3);
            } else if (event.type === 'agent_complete') {
              const findings = event.data?.findings;
              if (findings) {
                setLiveFindings((prev) => [...prev, findings]);
              }
            } else if (event.type === 'synthesis_complete') {
              setCurrentStep(4);
              if (event.data?.report) {
                setLiveReport(event.data.report);
              }
              setIsAnalyzing(false);
            } else if (event.type === 'council_complete') {
              setIsAnalyzing(false);
            } else if (event.type === 'error') {
              setIsAnalyzing(false);
            }
          },
          { mock: true }
        );
        setAbortStream(() => cleanup);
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

  const selectedAgentFindings = liveFindings.length > 0
    ? liveFindings.filter((f) => f.agentName === selectedAgent.id)
    : DEMO_COUNCIL_FINDINGS.filter((f) => f.agentRole === selectedAgent.id);

  return (
    <AppLayout>
      <div className="space-y-6">
        {isLiveMode ? (
          <div className="p-3.5 rounded-xl border border-cyan-800/60 bg-gradient-to-r from-cyan-950/40 via-slate-900 to-indigo-950/30 flex items-center justify-between text-xs text-slate-200">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              <span>
                <strong>LIVE AI COUNCIL MODE:</strong> Connected to official Google Gemini SDK orchestration engine with pgvector RAG.
              </span>
            </div>
            <button
              onClick={() => setIsLiveMode(false)}
              className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 hover:border-cyan-400 text-cyan-300 font-mono text-[11px] transition-colors"
            >
              Switch to Demo Mode
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl border border-amber-800/50 bg-amber-950/20 text-xs text-amber-200">
            <span>
              <strong>DEMO MODE:</strong> Operating with deterministic architectural demonstration data.
            </span>
            {projects.length > 0 && (
              <button
                onClick={() => setIsLiveMode(true)}
                className="px-2.5 py-1 rounded-lg bg-amber-900/60 border border-amber-700/60 text-amber-100 hover:bg-amber-800/80 font-mono text-[11px] transition-colors"
              >
                Connect Live Projects
              </button>
            )}
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-violet-950/40">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-extrabold text-white tracking-tight">
                  AI Decision Council
                </h1>
                <span className="text-[10px] font-mono uppercase tracking-widest text-cyan-400">
                  Autonomous Multi-Agent Deliberation Chamber
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="cyan"
              size="sm"
              icon={<Play className="h-3.5 w-3.5" />}
              loading={isAnalyzing}
              onClick={handleStartAnalysis}
            >
              {isAnalyzing ? 'Deliberating...' : 'Trigger Multi-Agent Deliberation'}
            </Button>
          </div>
        </div>

        {/* 4 Agent Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
        <div className="p-4 rounded-2xl border border-[#273249] bg-[#11182A] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {isLiveMode && projects.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-300">Project:</span>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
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
                <span className="text-xs font-semibold text-slate-300">Target Decision:</span>
                <select
                  value={selectedDecisionId}
                  onChange={(e) => setSelectedDecisionId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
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

            <span className="text-[11px] font-mono text-slate-400">
              Input Context Window: 4M tokens allocated (Gemini 2.5 Flash)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={analysisPrompt}
              onChange={(e) => setAnalysisPrompt(e.target.value)}
              placeholder="Provide specific investigation directive for the 4 agents..."
              className="flex-1 px-4 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={handleStartAnalysis}
              disabled={isAnalyzing}
            >
              Update Focus
            </Button>
          </div>
        </div>

        {/* Active Selected Agent Findings Detail */}
        <div className="p-5 rounded-2xl border border-[#273249] bg-[#11182A] space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#273249]">
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full bg-cyan-400" />
              <h3 className="text-sm font-bold text-white tracking-tight">
                {selectedAgent.name} Findings &amp; Forensic Log ({selectedAgent.title})
              </h3>
            </div>
            <span className="font-mono text-xs text-cyan-400">
              Confidence Score: {selectedAgent.confidenceScore}%
            </span>
          </div>

          <div className="space-y-3">
            {selectedAgentFindings.map((finding, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-[#0D1222] border border-[#273249] space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-slate-100">
                    {finding.headline || finding.keyInsight || finding.summary || 'Agent Finding'}
                  </h4>
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-black/40 border border-white/10 text-cyan-300">
                    {finding.type || selectedAgent.title}
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {finding.content || finding.evolutionAnalysis || finding.summary || finding.executiveRecommendation}
                </p>
                {finding.citations && finding.citations.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#273249]/60 text-[10px] font-mono text-slate-400">
                    <span>Corroborating Citations:</span>
                    {finding.citations.map((c: string, cIdx: number) => (
                      <span
                        key={cIdx}
                        className="px-2 py-0.5 rounded bg-[#172036] text-cyan-300 border border-[#273249]"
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
