'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Decision, DecisionCategory, DecisionPriority } from '@/types';
import { Plus, Trash2, FileText, HelpCircle, ShieldAlert } from 'lucide-react';

interface CreateDecisionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newDecision: Decision) => void;
}

export const CreateDecisionModal: React.FC<CreateDecisionModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<DecisionCategory>('architecture');
  const [priority, setPriority] = useState<DecisionPriority>('high');
  const [reasoning, setReasoning] = useState('');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [assumptions, setAssumptions] = useState<string[]>(['']);
  const [alternativeName, setAlternativeName] = useState('');
  const [alternativeReason, setAlternativeReason] = useState('');

  const handleAddAssumption = () => setAssumptions([...assumptions, '']);
  const handleRemoveAssumption = (idx: number) =>
    setAssumptions(assumptions.filter((_, i) => i !== idx));
  const handleAssumptionChange = (val: string, idx: number) => {
    const updated = [...assumptions];
    updated[idx] = val;
    setAssumptions(updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !reasoning.trim()) return;

    const newDec: Decision = {
      id: `dec-${Date.now()}`,
      code: `DEC-${Math.floor(100 + Math.random() * 900)}`,
      title,
      description,
      category,
      status: 'draft',
      priority,
      owner: {
        name: 'Alex Rivera',
        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
        role: 'Lead Architect',
      },
      projectId: 'proj-1',
      projectName: 'Payment Kernel v2.4',
      createdAt: new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString().split('T')[0],
      reasoning,
      assumptions: assumptions.filter((a) => a.trim() !== ''),
      evidenceIds: [],
      alternativesConsidered: alternativeName.trim()
        ? [
            {
              name: alternativeName,
              pros: ['Initial candidate evaluated'],
              cons: ['Higher operational complexity or latency overhead'],
              rejectionReason: alternativeReason || 'Suboptimal performance or compliance fit',
            },
          ]
        : [],
      expectedOutcome,
      riskScore: priority === 'critical' ? 65 : priority === 'high' ? 40 : 20,
      reviewers: [
        {
          name: 'Marcus Vance',
          avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100',
          status: 'pending',
        },
      ],
      tags: [category, priority],
    };

    onCreated(newDec);
    onClose();

    // Reset form
    setTitle('');
    setDescription('');
    setReasoning('');
    setExpectedOutcome('');
    setAssumptions(['']);
    setAlternativeName('');
    setAlternativeReason('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Draft Architectural Decision Record"
      description="Register a new architectural hypothesis, formal rationale, and active assumptions into the immutable docket."
      maxWidth="2xl"
      footer={
        <div className="flex items-center justify-end gap-2.5 font-mono text-xs">
          <Button variant="outline" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button
            variant="ochre"
            size="sm"
            onClick={handleSubmit}
            disabled={!title.trim() || !reasoning.trim()}
          >
            Commit Draft to Docket
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 font-mono text-xs">
        {/* Title */}
        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            Decision Title <span className="text-amber-400">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Migrate Distributed Lock Mechanism from Zookeeper to Redis Redlock"
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs"
          />
        </div>

        {/* Category & Priority Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
              Architectural Domain
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DecisionCategory)}
              className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
            >
              <option value="architecture">System Architecture</option>
              <option value="infrastructure">Infrastructure &amp; Networking</option>
              <option value="security">Security &amp; Cryptography</option>
              <option value="data">Data Persistence &amp; Storage</option>
              <option value="ai-ml">AI / ML Infrastructure</option>
              <option value="compliance">Regulatory Compliance</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
              Priority &amp; Blast Tier
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as DecisionPriority)}
              className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
            >
              <option value="critical">Critical (Broad Service Blast Radius)</option>
              <option value="high">High (Bounded Domain Impact)</option>
              <option value="medium">Medium (Component Isolated)</option>
              <option value="low">Low (Local Configuration)</option>
            </select>
          </div>
        </div>

        {/* Summary Description */}
        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            Executive Summary / Problem Statement
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="State the core architectural conflict, performance bottleneck, or compliance mandate requiring this decision..."
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs leading-relaxed"
          />
        </div>

        {/* Formal Rationale */}
        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            Documented Rationale &amp; Evidence Citations <span className="text-amber-400">*</span>
          </label>
          <textarea
            rows={3}
            required
            value={reasoning}
            onChange={(e) => setReasoning(e.target.value)}
            placeholder="Explain why this option was chosen over alternatives. Cite empirical trade-offs, benchmark numbers, and constraints..."
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs leading-relaxed"
          />
        </div>

        {/* Untested Assumptions */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
              Untested Axioms &amp; Assumptions
            </label>
            <button
              type="button"
              onClick={handleAddAssumption}
              className="flex items-center gap-1 text-[10px] text-amber-400 hover:text-amber-300 transition-colors"
            >
              <Plus className="h-3 w-3" />
              <span>Add Axiom</span>
            </button>
          </div>
          <div className="space-y-1.5">
            {assumptions.map((asm, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="text-[10px] text-slate-400 font-bold shrink-0">#{idx + 1}</span>
                <input
                  type="text"
                  value={asm}
                  onChange={(e) => handleAssumptionChange(e.target.value, idx)}
                  placeholder="e.g. Network latency between DB and cache remains below 2ms under 50k QPS"
                  className="flex-1 px-2.5 py-1.5 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs"
                />
                {assumptions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAssumption(idx)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Expected Production Outcome */}
        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            Target Empirical Outcome
          </label>
          <input
            type="text"
            value={expectedOutcome}
            onChange={(e) => setExpectedOutcome(e.target.value)}
            placeholder="e.g. P99 latency reduced from 140ms to <35ms; zero split-brain partition errors"
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs"
          />
        </div>

        {/* Rejected Alternative */}
        <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Rejected Alternative Specimen (Optional)
          </span>
          <input
            type="text"
            value={alternativeName}
            onChange={(e) => setAlternativeName(e.target.value)}
            placeholder="Alternative candidate (e.g. Apache Pulsar BookKeeper)"
            className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#11151D] border border-[#262F3E] text-slate-100 text-xs placeholder-slate-400 focus:outline-none"
          />
          <input
            type="text"
            value={alternativeReason}
            onChange={(e) => setAlternativeReason(e.target.value)}
            placeholder="Empirical rejection rationale (e.g. Excessive JVM heap overhead for edge pods)"
            className="w-full px-2.5 py-1.5 rounded-[2px] bg-[#11151D] border border-[#262F3E] text-slate-100 text-xs placeholder-slate-400 focus:outline-none"
          />
        </div>
      </form>
    </Modal>
  );
};
