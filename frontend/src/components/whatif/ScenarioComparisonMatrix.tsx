'use client';

import React, { useState, useEffect } from 'react';
import { DEMO_SCENARIOS } from '@/data/mockData';
import { ScenarioAlternative } from '@/types';
import { GitFork, CheckCircle, XCircle, Plus } from 'lucide-react';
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
            recommendationLevel: (created.recommendationLevel?.toLowerCase() || 'viable') as ScenarioAlternative['recommendationLevel'],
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
        return <Badge variant="success" dot>[ RECOMMENDED ]</Badge>;
      case 'viable':
        return <Badge variant="ochre" dot>[ VIABLE BRANCH ]</Badge>;
      case 'discouraged':
        return <Badge variant="danger" dot>[ DISCOURAGED ]</Badge>;
    }
  };

  return (
    <div className="space-y-5 font-mono">
      {/* Top Selector & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[2px] border border-[#262F3E] bg-[#131720]">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="font-mono text-xs uppercase text-amber-400 font-bold">
              [ BASELINE ADR: DEC-104 // VECTOR STORE TOPOLOGY ]
            </span>
            {isLiveSource ? (
              <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 font-bold">
                [ LIVE POSTGRESQL SCENARIOS ]
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono bg-amber-950/60 border border-amber-800/60 text-amber-400 font-bold">
                [ ARCHIVAL SPECIMEN SET ]
              </span>
            )}
          </div>
          <h3 className="text-sm font-bold text-white tracking-wider uppercase">
            Counterfactual Branching Matrix
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
            Simulate alternative architectural trajectories, projected cost delta, and downstream blast radius.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => setIsModalOpen(true)}
        >
          BRANCH NEW SCENARIO
        </Button>
      </div>

      {/* Branching Tree Visualizer Strip */}
      <div className="p-3 rounded-[2px] border border-[#262F3E] bg-[#0D0F14] text-[11px] text-slate-400 flex items-center justify-between overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-amber-400 font-bold">[ ROOT: DEC-104 ]</span>
          <span className="text-slate-600">──────┬──────</span>
          <span className="text-slate-300 font-bold">[ {scenarios.length} HYPOTHETICAL FORKS ]</span>
        </div>
        <span className="text-[10px] text-slate-500 uppercase shrink-0">
          [ DIVERGENCE DEPTH: LEVEL 01 // ORTHOGONAL FORK ]
        </span>
      </div>

      {/* Scenario Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {scenarios.map((sc) => {
          const isSelected = sc.id === selectedScenarioId;
          return (
            <div
              key={sc.id}
              onClick={() => setSelectedScenarioId(sc.id)}
              className={`p-4 rounded-[2px] border transition-colors cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'border-amber-400 bg-[#181F2B]'
                  : 'border-[#262F3E] bg-[#131720] hover:border-[#3E4C63] hover:bg-[#161B26]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-bold text-white font-sans">
                    {sc.name}
                  </h4>
                  {getRecommendationBadge(sc.recommendationLevel)}
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed font-sans line-clamp-3">
                  {sc.description}
                </p>

                <div className="p-2 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-[10px] font-mono text-amber-300">
                  <span className="text-slate-500 uppercase">[ DIVERGENCE ]:</span> {sc.divergencePoint}
                </div>
              </div>

              <div className="pt-3 border-t border-[#262F3E] mt-3 flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-500 uppercase">IMPACT QUOTIENT:</span>
                <span className="font-bold text-amber-400">{sc.impactScore} / 100</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detailed Side-by-Side Analysis of Selected Scenario */}
      <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#262F3E] gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-[2px] bg-[#161B26] border border-[#262F3E] flex items-center justify-center text-amber-400 shrink-0">
              <GitFork className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                {activeScenario.name}
              </h4>
              <span className="text-[11px] text-amber-400 font-mono font-bold">
                [ COST DELTA: {activeScenario.estimatedCostChange} ]
              </span>
            </div>
          </div>
          {getRecommendationBadge(activeScenario.recommendationLevel)}
        </div>

        {/* Risk Assessment */}
        <div className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] space-y-1 text-xs">
          <span className="text-slate-500 font-mono text-[10px] uppercase font-bold">
            [ SIMULATED RISK ASSESSMENT &amp; SYSTEM FRICTION ]
          </span>
          <p className="text-slate-200 leading-relaxed font-sans">{activeScenario.riskAssessment}</p>
        </div>

        {/* Pros & Cons Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-emerald-900/60 space-y-2">
            <span className="font-mono text-emerald-400 font-bold uppercase text-[10px]">
              [ STRATEGIC ADVANTAGES ]
            </span>
            <ul className="space-y-1.5 text-slate-300 font-sans text-xs">
              {activeScenario.pros.map((p, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-rose-900/60 space-y-2">
            <span className="font-mono text-rose-400 font-bold uppercase text-[10px]">
              [ TRADE-OFFS &amp; INQUEST CAVEATS ]
            </span>
            <ul className="space-y-1.5 text-slate-300 font-sans text-xs">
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
        title="BRANCH NEW COUNTERFACTUAL SCENARIO"
        description="Fork DEC-104 into an exploratory branch to evaluate architectural alternatives."
        maxWidth="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsModalOpen(false)}>
              CANCEL
            </Button>
            <Button variant="primary" onClick={handleCreateScenario} disabled={!newScenarioName.trim() || isSubmitting}>
              {isSubmitting ? 'BRANCHING...' : 'SIMULATE FORK'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateScenario} className="space-y-3 text-xs font-mono">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1 uppercase">
              [ SCENARIO BRANCH IDENTIFIER ]
            </label>
            <input
              type="text"
              required
              value={newScenarioName}
              onChange={(e) => setNewScenarioName(e.target.value)}
              placeholder="e.g. Serverless ClickHouse Vector Indexing"
              className="w-full px-3 py-2 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400 font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1 uppercase">
              [ ARCHITECTURAL DIVERGENCE SPECIFICATION ]
            </label>
            <textarea
              rows={3}
              value={newScenarioDesc}
              onChange={(e) => setNewScenarioDesc(e.target.value)}
              placeholder="Describe the counterfactual topology and divergence point."
              className="w-full px-3 py-2 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400 font-mono resize-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1 uppercase">
              [ PROJECTED ANNUAL COST VARIANCE ]
            </label>
            <input
              type="text"
              value={newScenarioCost}
              onChange={(e) => setNewScenarioCost(e.target.value)}
              placeholder="e.g. -$80,000 / year"
              className="w-full px-3 py-2 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400 font-mono"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
