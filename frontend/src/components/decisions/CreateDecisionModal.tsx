'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Decision, DecisionCategory, DecisionPriority } from '@/types';
import { Plus, Trash2 } from 'lucide-react';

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
        role: 'Systems Architect',
      },
      projectId: 'proj-1',
      projectName: 'Core Ledger Vector Migration',
      createdAt: new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString().split('T')[0],
      reasoning,
      assumptions: assumptions.filter((a) => a.trim() !== ''),
      evidenceIds: [],
      alternativesConsidered: alternativeName.trim()
        ? [
            {
              name: alternativeName,
              pros: ['Initial alternative option'],
              cons: ['Higher cost or operational overhead'],
              rejectionReason: alternativeReason || 'Suboptimal architectural fit',
            },
          ]
        : [],
      expectedOutcome,
      riskScore: priority === 'critical' ? 65 : priority === 'high' ? 40 : 20,
      reviewers: [
        {
          name: 'Sarah Chen',
          avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100',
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
      title="Create Architectural Decision Record"
      description="Record rationale, assumptions, alternatives and evidence requirements before production commit."
      maxWidth="2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button
            variant="cyan"
            onClick={handleSubmit}
            disabled={!title.trim() || !reasoning.trim()}
            type="submit"
          >
            Submit for Council Review
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Title */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Decision Title <span className="text-rose-400">*</span>
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Migrate Session Invalidation from DB Polling to Redis Bloom Filter"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 transition-colors"
          />
        </div>

        {/* Category & Priority */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DecisionCategory)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              <option value="architecture">Architecture</option>
              <option value="infrastructure">Infrastructure</option>
              <option value="security">Security & Auth</option>
              <option value="data">Data Pipeline</option>
              <option value="ai-ml">AI & Reasoning Platform</option>
              <option value="compliance">Compliance & Legal</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as DecisionPriority)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 focus:outline-none focus:border-cyan-400"
            >
              <option value="low">Low Impact</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical (Tier-1)</option>
            </select>
          </div>
        </div>

        {/* Summary Description */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Summary Description</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="High-level architectural problem and proposed solution scope."
            className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
          />
        </div>

        {/* Forensic Reasoning */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Forensic Reasoning & Justification <span className="text-rose-400">*</span>
          </label>
          <textarea
            rows={3}
            required
            value={reasoning}
            onChange={(e) => setReasoning(e.target.value)}
            placeholder="Explain why this decision was chosen over default approaches. Cite benchmarks or constraints."
            className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
          />
        </div>

        {/* Active Assumptions */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-slate-300">
              Key Assumptions Underpinning Decision
            </label>
            <button
              type="button"
              onClick={handleAddAssumption}
              className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-mono"
            >
              <Plus className="h-3 w-3" />
              <span>Add Assumption</span>
            </button>
          </div>
          <div className="space-y-2">
            {assumptions.map((asm, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={asm}
                  onChange={(e) => handleAssumptionChange(e.target.value, idx)}
                  placeholder={`Assumption ${idx + 1} (e.g. Latency target < 10ms)`}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#0D1222] border border-[#273249] text-slate-100 text-xs focus:outline-none focus:border-cyan-400"
                />
                {assumptions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAssumption(idx)}
                    className="p-1.5 text-slate-400 hover:text-rose-400 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Primary Alternative Considered */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[#0D1222] border border-[#273249]/70">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Alternative Evaluated
            </label>
            <input
              type="text"
              value={alternativeName}
              onChange={(e) => setAlternativeName(e.target.value)}
              placeholder="e.g. Managed Pinecone SaaS"
              className="w-full px-3 py-1.5 rounded-lg bg-[#11182A] border border-[#273249] text-slate-100 text-xs focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Primary Reason for Rejection
            </label>
            <input
              type="text"
              value={alternativeReason}
              onChange={(e) => setAlternativeReason(e.target.value)}
              placeholder="e.g. Failed EU sovereign boundary mandate"
              className="w-full px-3 py-1.5 rounded-lg bg-[#11182A] border border-[#273249] text-slate-100 text-xs focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {/* Expected Outcome */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Expected Outcome</label>
          <input
            type="text"
            value={expectedOutcome}
            onChange={(e) => setExpectedOutcome(e.target.value)}
            placeholder="e.g. $142k annualized savings, zero compliance violations."
            className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="p-2.5 rounded-xl bg-[#080B16] border border-[#273249] text-[11px] text-slate-400 font-mono">
          Note: Decision recorded in active UI state. Persistent database saving and automatic vector indexing activate in Phase 3.
        </div>
      </form>
    </Modal>
  );
};

