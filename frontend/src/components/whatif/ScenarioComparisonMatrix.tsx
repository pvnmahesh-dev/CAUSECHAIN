'use client';

import React, { useState, useEffect } from 'react';
import { DEMO_SCENARIOS } from '@/data/mockData';
import { ScenarioAlternative } from '@/types';
import { GitFork, CheckCircle, XCircle, Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import { fetchProjects, fetchDecisionsByProject, fetchDecisionScenarios, createScenario as apiCreateScenario } from '@/services/api';

export const ScenarioComparisonMatrix: React.FC = () => {
  const [scenarios, setScenarios] = useState<ScenarioAlternative[]>(DEMO_SCENARIOS);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(DEMO_SCENARIOS[0].id);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newScenarioName, setNewScenarioName] = useState('');
  const [newScenarioDesc, setNewScenarioDesc] = useState('');
  const [newScenarioCost, setNewScenarioCost] = useState('');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeDecisionId, setActiveDecisionId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLiveSource, setIsLiveSource] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadScenarios() {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          if (isMounted) setActiveProjectId(projects[0].id);
          const decResult = await fetchDecisionsByProject(projects[0].id);
          if (decResult && decResult.decisions && decResult.decisions.length > 0) {
            const decId = decResult.decisions[0].id;
            if (isMounted) setActiveDecisionId(decId);
            const liveScenarios = await fetchDecisionScenarios(projects[0].id, decId);
            if (isMounted && liveScenarios && liveScenarios.length > 0) {
              setScenarios(liveScenarios);
              setSelectedScenarioId(liveScenarios[0].id);
              setIsLiveSource(true);
            }
          }
        }
      } catch {
        // Fallback to DEMO_SCENARIOS
      }
    }
    loadScenarios();
    return () => {
      isMounted = false;
    };
  }, []);

  const activeScenario = scenarios.find((s) => s.id === selectedScenarioId) || scenarios[0];

  const handleCreateScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScenarioName.trim() || isSubmitting) return;

    const payload = {
      name: newScenarioName.trim(),
      description: newScenarioDesc || 'User-defined counterfactual scenario for impact simulation.',
      divergencePoint: 'Custom Architectural Branch',
      impactScore: 84,
      riskAssessment: 'Simulated Moderate Risk: Requires latency benchmarking before rollout.',
      estimatedCostChange: newScenarioCost || '-$50,000 / year',
      pros: ['Tailored to custom business criteria', 'Independent execution pipeline'],
      cons: ['Requires new custom integration test suite'],
      recommendationLevel: 'viable',
    };

    if (activeProjectId && activeDecisionId) {
      try {
        setIsSubmitting(true);
        const created = await apiCreateScenario(activeProjectId, activeDecisionId, payload);
        if (created) {
          const formatted: ScenarioAlternative = {
            id: created.id,
            name: created.name,
            description: created.description,
            divergencePoint: created.divergencePoint,
            impactScore: created.impactScore,
            riskAssessment: created.riskAssessment,
            estimatedCostChange: created.estimatedCostChange,
            pros: created.pros || [],
            cons: created.cons || [],
            recommendationLevel: (created.recommendationLevel?.toLowerCase() || 'viable') as any,
          };
          setScenarios([...scenarios, formatted]);
          setSelectedScenarioId(formatted.id);
          setIsModalOpen(false);
          setNewScenarioName('');
          setNewScenarioDesc('');
          setNewScenarioCost('');
          return;
        }
      } catch {
        // Fallback to local state update below
      } finally {
        setIsSubmitting(false);
      }
    }

    const newScen: ScenarioAlternative = {
      id: `sc-${Date.now()}`,
      ...payload,
      recommendationLevel: 'viable',
    };

    setScenarios([...scenarios, newScen]);
    setSelectedScenarioId(newScen.id);
    setIsModalOpen(false);
    setNewScenarioName('');
    setNewScenarioDesc('');
    setNewScenarioCost('');
  };

  const getRecommendationBadge = (level: ScenarioAlternative['recommendationLevel']) => {
    switch (level) {
      case 'recommended':
        return <Badge variant="success" dot>Recommended</Badge>;
      case 'viable':
        return <Badge variant="cyan" dot>Viable Alternative</Badge>;
      case 'discouraged':
        return <Badge variant="danger" dot>Discouraged</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Selector & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-[#273249] bg-[#11182A]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs uppercase text-cyan-400 font-bold">
              Active Baseline Decision: DEC-104
            </span>
            {isLiveSource ? (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-950/60 border border-emerald-800/60 text-emerald-400">
                Live PostgreSQL Scenarios
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-950/60 border border-amber-800/60 text-amber-400">
                Sample Scenario Dataset
              </span>
            )}
          </div>
          <h3 className="text-base font-bold text-slate-100 tracking-tight">
            Scenario Counterfactual Sandbox
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Simulate alternative architectural paths, projected trade-offs, and compliance blast radius.
          </p>
        </div>
        <Button
          variant="cyan"
          size="sm"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setIsModalOpen(true)}
        >
          Branch New Scenario
        </Button>
      </div>

      {/* Scenario Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {scenarios.map((sc) => {
          const isSelected = sc.id === selectedScenarioId;
          return (
            <div
              key={sc.id}
              onClick={() => setSelectedScenarioId(sc.id)}
              className={`p-5 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'border-cyan-400 bg-[#172036] shadow-xl shadow-cyan-950/20'
                  : 'border-[#273249] bg-[#11182A] hover:border-slate-500'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-bold text-white tracking-tight leading-snug">
                    {sc.name}
                  </h4>
                  {getRecommendationBadge(sc.recommendationLevel)}
                </div>

                <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                  {sc.description}
                </p>

                <div className="p-2.5 rounded-lg bg-[#0D1222] border border-[#273249] text-[11px] font-mono text-cyan-300">
                  Divergence: {sc.divergencePoint}
                </div>
              </div>

              <div className="pt-4 border-t border-[#273249]/60 mt-4 flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">Impact Score:</span>
                <span className="font-bold text-slate-100">{sc.impactScore} / 100</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Side-by-Side Analysis of Selected Scenario */}
      <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-[#273249]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-cyan-950 border border-cyan-800/60 flex items-center justify-center text-cyan-400">
              <GitFork className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-base font-bold text-white tracking-tight">
                {activeScenario.name}
              </h4>
              <span className="text-xs text-slate-400 font-mono">
                Projected Cost Variance: {activeScenario.estimatedCostChange}
              </span>
            </div>
          </div>
          {getRecommendationBadge(activeScenario.recommendationLevel)}
        </div>

        {/* Risk Assessment */}
        <div className="p-4 rounded-xl bg-[#0D1222] border border-[#273249] space-y-1.5 text-xs">
          <span className="text-slate-400 font-mono text-[10px] uppercase font-bold">
            Simulated Risk Profile
          </span>
          <p className="text-slate-200 leading-relaxed">{activeScenario.riskAssessment}</p>
        </div>

        {/* Pros & Cons Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-900/50 space-y-2">
            <span className="font-mono text-emerald-400 font-bold uppercase text-[11px]">
              Strategic Advantages
            </span>
            <ul className="space-y-1 text-slate-200">
              {activeScenario.pros.map((p, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-900/50 space-y-2">
            <span className="font-mono text-rose-400 font-bold uppercase text-[11px]">
              Trade-Offs & Dependencies
            </span>
            <ul className="space-y-1 text-slate-200">
              {activeScenario.cons.map((c, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Create Scenario Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Branch New Counterfactual Scenario"
        description="Fork DEC-104 into an exploratory branch to evaluate architectural alternatives."
        maxWidth="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="cyan" onClick={handleCreateScenario} disabled={!newScenarioName.trim()}>
              Simulate Scenario
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateScenario} className="space-y-4 text-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Scenario Branch Name
            </label>
            <input
              type="text"
              required
              value={newScenarioName}
              onChange={(e) => setNewScenarioName(e.target.value)}
              placeholder="e.g. Serverless ClickHouse Vector Indexing"
              className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Architectural Description
            </label>
            <textarea
              rows={3}
              value={newScenarioDesc}
              onChange={(e) => setNewScenarioDesc(e.target.value)}
              placeholder="Describe the counterfactual topology and divergence point."
              className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Estimated Annual Cost Variance
            </label>
            <input
              type="text"
              value={newScenarioCost}
              onChange={(e) => setNewScenarioCost(e.target.value)}
              placeholder="e.g. -$80,000 / year"
              className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
