'use client';

import React, { useState, useEffect } from 'react';
import { DEMO_SCENARIOS } from '@/data/mockData';
import { ScenarioAlternative } from '@/types';
import { GitFork, CheckCircle, XCircle, Plus, ArrowRight, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import {
  fetchProjects,
  fetchDecisionsByProject,
  fetchDecisionScenarios,
  createScenario as apiCreateScenario,
} from '@/services/api';

function getRecommendationMeta(level: ScenarioAlternative['recommendationLevel']) {
  switch (level) {
    case 'recommended':
      return {
        label: 'Recommended',
        variant: 'emerald' as const,
        scoreColor: 'text-accent-2',
      };
    case 'viable':
      return {
        label: 'Viable branch',
        variant: 'ochre' as const,
        scoreColor: 'text-accent',
      };
    default:
      return {
        label: 'Discouraged',
        variant: 'crimson' as const,
        scoreColor: 'text-crt-r',
      };
  }
}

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
  const activeMeta = getRecommendationMeta(activeScenario.recommendationLevel);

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
      recommendationLevel: 'viable' as const,
    };

    if (activeProjectId && activeDecisionId) {
      setIsSubmitting(true);
      try {
        const created = await apiCreateScenario(activeProjectId, activeDecisionId, payload);
        const normalized: ScenarioAlternative = {
          id: created?.id || `sc-${Date.now()}`,
          name: created?.name || payload.name,
          description: created?.description || payload.description,
          divergencePoint: created?.divergencePoint || payload.divergencePoint,
          impactScore: created?.impactScore ?? payload.impactScore,
          riskAssessment: created?.riskAssessment || payload.riskAssessment,
          estimatedCostChange: created?.estimatedCostChange || payload.estimatedCostChange,
          pros: created?.pros ?? payload.pros,
          cons: created?.cons ?? payload.cons,
          recommendationLevel: (created?.recommendationLevel?.toLowerCase() || 'viable') as ScenarioAlternative['recommendationLevel'],
        };
        setScenarios((prev) => [...prev, normalized]);
        setSelectedScenarioId(normalized.id);
        setIsModalOpen(false);
        setNewScenarioName('');
        setNewScenarioDesc('');
        setNewScenarioCost('');
        return;
      } catch {
        // Fallback to local state if API fails
      } finally {
        setIsSubmitting(false);
      }
    }

    const newBranch: ScenarioAlternative = {
      id: `sc-${Date.now()}`,
      ...payload,
    };
    setScenarios((prev) => [...prev, newBranch]);
    setSelectedScenarioId(newBranch.id);
    setIsModalOpen(false);
    setNewScenarioName('');
    setNewScenarioDesc('');
    setNewScenarioCost('');
  };

  return (
    <div className="space-y-5">
      {/* Branch Pipeline Bar & Fork Action */}
      <section aria-label="Simulation controls" className="arcade-well p-4 bg-paper-2">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="bg-paper border border-ink px-2.5 py-1 font-bold text-ink">
              Baseline DEC-104
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-ink-3 shrink-0" aria-hidden="true" />
            <span className="bg-paper-3 border border-rule px-2.5 py-1 text-ink-2 tabular-nums">
              {scenarios.length} hypothetical forks
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-ink-3 shrink-0" aria-hidden="true" />
            <span className="bg-paper-3 border border-rule px-2.5 py-1 text-ink truncate max-w-[260px]">
              Active: {activeScenario.name}
            </span>
            <span className="text-ink-3 px-1">
              {isLiveSource ? 'Live backend feed' : 'Archive simulation data'}
            </span>
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setIsModalOpen(true)}
            className="shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Branch New Scenario</span>
          </Button>
        </div>
      </section>

      {/* Scenario Selector Cards */}
      <section aria-label="Counterfactual fork selector">
        <div className="arcade-stagger grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {scenarios.map((scenario, idx) => {
            const isSelected = scenario.id === activeScenario.id;
            const meta = getRecommendationMeta(scenario.recommendationLevel);

            return (
              <button
                key={scenario.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedScenarioId(scenario.id)}
                className={`arcade-motion-card text-left p-4 cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-paper-3 border-2 border-ink border-t-4 border-t-accent shadow-[var(--shadow-card)]'
                    : 'bg-paper-2 border-2 border-rule hover:border-ink hover:bg-paper-3'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[11px] font-bold px-2 py-0.5 border tabular-nums ${isSelected
                        ? 'bg-accent text-accent-ink border-ink'
                        : 'bg-paper text-ink-2 border-rule'
                        }`}
                    >
                      Fork {String(idx + 1).padStart(2, '0')}
                    </span>
                    <Badge variant={meta.variant} dot={false}>
                      {meta.label}
                    </Badge>
                  </div>

                  <h3 className="text-base font-bold text-ink leading-snug">
                    {scenario.name}
                  </h3>

                  <p className="text-xs text-ink-2 line-clamp-2 leading-relaxed">
                    {scenario.description}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-rule flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                  <span className="text-ink-2 truncate">{scenario.estimatedCostChange}</span>
                  <span className={`font-bold shrink-0 ${meta.scoreColor}`}>
                    Impact {scenario.impactScore}/100
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Scenario Detail Dossier */}
      <section
        key={activeScenario.id}
        aria-label="Selected scenario analysis"
        className="arcade-well arcade-tab-panel overflow-hidden"
      >
        {/* Header Band */}
        <div className="arcade-crt-grille bg-paper-3 border-b-2 border-rule p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 bg-paper border border-ink px-2 py-0.5 font-mono text-[11px] font-bold text-ink">
                  <GitFork className="w-3.5 h-3.5 text-accent" />
                  Selected counterfactual
                </span>
                <Badge variant={activeMeta.variant} dot={false}>
                  {activeMeta.label}
                </Badge>
                <span className="inline-flex items-center bg-paper border border-rule px-2 py-0.5 font-mono text-[11px] text-ink-2 tabular-nums">
                  Cost delta: {activeScenario.estimatedCostChange}
                </span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl text-ink leading-tight max-w-none">
                {activeScenario.name}
              </h2>

              <p className="text-sm text-ink-2 leading-relaxed max-w-none">
                {activeScenario.description}
              </p>
            </div>

            {/* Silkscreen Impact Readout */}
            <div className="shrink-0 bg-paper border-2 border-ink px-5 py-4 shadow-[4px_4px_0_var(--color-accent)] min-w-[172px]">
              <div className="flex items-baseline gap-1.5">
                <span className={`font-pixel text-[40px] leading-none tabular-nums ${activeMeta.scoreColor}`}>
                  {activeScenario.impactScore}
                </span>
                <span className="font-mono text-xs text-ink-3 tabular-nums">/100</span>
              </div>
              <div className="mt-1.5 font-mono text-xs font-bold text-ink-2">
                Projected impact score
              </div>
            </div>
          </div>
        </div>

        {/* Divergence Point & Risk Strip */}
        <div className="bg-paper-2 border-b-2 border-rule grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-rule">
          <div className="p-4 sm:p-5 space-y-1">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-ink-2">
              <GitFork className="w-3.5 h-3.5 text-accent shrink-0" />
              <span>Divergence point</span>
            </div>
            <p className="text-sm text-ink font-medium">{activeScenario.divergencePoint}</p>
          </div>

          <div className="p-4 sm:p-5 space-y-1">
            <div className="flex items-center gap-2 font-mono text-xs font-bold text-ink-2">
              <ShieldAlert className="w-3.5 h-3.5 text-crt-r shrink-0" />
              <span>Risk assessment</span>
            </div>
            <p className="text-sm text-ink font-medium">{activeScenario.riskAssessment}</p>
          </div>
        </div>

        {/* Two-Player Matrix: Advantages vs Caveats */}
        <div className="p-5 sm:p-6 bg-paper-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Strategic Advantages (Player 1 / Acid) */}
          <div className="bg-paper-3 border-2 border-ink border-t-4 border-t-accent-2 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-rule">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-accent-2 shrink-0" />
                <h3 className="font-mono text-xs font-bold text-accent-2">
                  Strategic advantages
                </h3>
              </div>
              <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                {activeScenario.pros.length} gains
              </span>
            </div>

            <ul className="space-y-2.5 text-sm text-ink">
              {activeScenario.pros.map((pro, idx) => (
                <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="font-mono text-xs font-bold text-accent-2 mt-0.5 tabular-nums">
                    +
                  </span>
                  <span>{pro}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Trade-offs & Caveats (Player 2 / CRT-Red) */}
          <div className="bg-paper-3 border-2 border-ink border-t-4 border-t-crt-r p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-rule">
              <div className="flex items-center gap-2">
                <XCircle className="w-4 h-4 text-crt-r shrink-0" />
                <h3 className="font-mono text-xs font-bold text-crt-r">
                  Trade-offs and caveats
                </h3>
              </div>
              <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                {activeScenario.cons.length} caveats
              </span>
            </div>

            <ul className="space-y-2.5 text-sm text-ink">
              {activeScenario.cons.map((con, idx) => (
                <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="font-mono text-xs font-bold text-crt-r mt-0.5 tabular-nums">
                    -
                  </span>
                  <span>{con}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Branch New Counterfactual Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Branch new counterfactual scenario"
      >
        <form onSubmit={handleCreateScenario} className="space-y-4">
          <p className="text-sm text-ink-2">
            Define a hypothetical trajectory off root decision DEC-104 to simulate cost and risk deltas.
          </p>
          <div className="space-y-1.5">
            <label htmlFor="scenario-name" className="block font-mono text-xs font-bold text-ink">
              Scenario title
            </label>
            <input
              id="scenario-name"
              type="text"
              required
              placeholder="e.g. Edge Redis Ephemeral Branch"
              value={newScenarioName}
              onChange={(e) => setNewScenarioName(e.target.value)}
              className="arcade-input"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="scenario-cost" className="block font-mono text-xs font-bold text-ink">
              Estimated cost delta
            </label>
            <input
              id="scenario-cost"
              type="text"
              placeholder="e.g. -$180,000 / year"
              value={newScenarioCost}
              onChange={(e) => setNewScenarioCost(e.target.value)}
              className="arcade-input"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="scenario-desc" className="block font-mono text-xs font-bold text-ink">
              Branch premise
            </label>
            <textarea
              id="scenario-desc"
              rows={3}
              placeholder="Describe the architectural assumption or operational divergence..."
              value={newScenarioDesc}
              onChange={(e) => setNewScenarioDesc(e.target.value)}
              className="arcade-input resize-y"
            />
          </div>

          <div className="pt-4 border-t-2 border-rule flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Simulating...' : 'Simulate Fork'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
