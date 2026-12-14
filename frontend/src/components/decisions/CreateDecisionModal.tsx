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
        <div className="flex items-center justify-end gap-2.5 font-body text-xs">
          <Button variant="outline" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button
            variant="ochre"
            size="sm"
            onClick={handleSubmit}
            disabled={!title.trim() || !reasoning.trim()}
            type="submit"
          >
            Commit Draft to Docket
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 font-body text-sm">
        {/* Title */}
        <div>
          <label htmlFor="adr-title-input" className="block text-xs font-bold text-ink mb-1.5">
            Decision title <span className="text-accent">*</span>
          </label>
          <input
            id="adr-title-input"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Migrate Distributed Lock Mechanism from Zookeeper to Redis Redlock"
            className="arcade-input w-full px-3 py-2 text-sm min-h-[38px] placeholder:text-muted"
          />
        </div>

        {/* Category & Priority Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="adr-category-select" className="block text-xs font-bold text-ink mb-1.5">
              Architectural domain
            </label>
            <select
              id="adr-category-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as DecisionCategory)}
              className="arcade-input w-full px-3 py-2 text-sm min-h-[38px]"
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
            <label htmlFor="adr-priority-select" className="block text-xs font-bold text-ink mb-1.5">
              Priority &amp; blast tier
            </label>
            <select
              id="adr-priority-select"
              value={priority}
              onChange={(e) => setPriority(e.target.value as DecisionPriority)}
              className="arcade-input w-full px-3 py-2 text-sm min-h-[38px]"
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
          <label htmlFor="adr-description-input" className="block text-xs font-bold text-ink mb-1.5">
            Executive summary / problem statement
          </label>
          <textarea
            id="adr-description-input"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="State the core architectural conflict, performance bottleneck, or compliance mandate requiring this decision..."
            className="arcade-input w-full px-3 py-2 text-sm leading-relaxed placeholder:text-muted"
          />
        </div>

        {/* Formal Rationale */}
        <div>
          <label htmlFor="adr-reasoning-input" className="block text-xs font-bold text-ink mb-1.5">
            Documented rationale &amp; evidence citations <span className="text-accent">*</span>
          </label>
          <textarea
            id="adr-reasoning-input"
            rows={3}
            required
            value={reasoning}
            onChange={(e) => setReasoning(e.target.value)}
            placeholder="Explain why this option was chosen over alternatives. Cite empirical trade-offs, benchmark numbers, and constraints..."
            className="arcade-input w-full px-3 py-2 text-sm leading-relaxed placeholder:text-muted"
          />
        </div>

        {/* Untested Assumptions */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold text-ink">
              Untested axioms &amp; assumptions
            </span>
            <button
              type="button"
              onClick={handleAddAssumption}
              className="inline-flex items-center gap-1 text-xs font-bold text-accent-2 hover:text-accent underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add axiom</span>
            </button>
          </div>
          <div className="space-y-2">
            {assumptions.map((asm, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="font-mono text-xs text-accent font-bold shrink-0 num">
                  #{idx + 1}
                </span>
                <input
                  type="text"
                  aria-label={`Axiom ${idx + 1}`}
                  value={asm}
                  onChange={(e) => handleAssumptionChange(e.target.value, idx)}
                  placeholder="e.g. Network latency between DB and cache remains below 2ms under 50k QPS"
                  className="arcade-input flex-1 px-3 py-1.5 text-sm min-h-[36px] placeholder:text-muted"
                />
                {assumptions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAssumption(idx)}
                    aria-label={`Remove axiom ${idx + 1}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-none border-2 border-rule bg-paper-2 text-ink-2 hover:text-crt-r hover:border-crt-r transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Expected Production Outcome */}
        <div>
          <label htmlFor="adr-outcome-input" className="block text-xs font-bold text-ink mb-1.5">
            Target empirical outcome
          </label>
          <input
            id="adr-outcome-input"
            type="text"
            value={expectedOutcome}
            onChange={(e) => setExpectedOutcome(e.target.value)}
            placeholder="e.g. P99 latency reduced from 140ms to <35ms; zero split-brain partition errors"
            className="arcade-input w-full px-3 py-2 text-sm min-h-[38px] placeholder:text-muted"
          />
        </div>

        {/* Rejected Alternative */}
        <div className="p-3.5 rounded-none bg-paper-3 border-2 border-rule space-y-2.5">
          <span className="text-xs font-bold text-ink-2 block">
            Rejected alternative specimen (optional)
          </span>
          <input
            type="text"
            aria-label="Alternative candidate"
            value={alternativeName}
            onChange={(e) => setAlternativeName(e.target.value)}
            placeholder="Alternative candidate (e.g. Apache Pulsar BookKeeper)"
            className="arcade-input w-full px-3 py-1.5 text-sm min-h-[36px] placeholder:text-muted"
          />
          <input
            type="text"
            aria-label="Empirical rejection rationale"
            value={alternativeReason}
            onChange={(e) => setAlternativeReason(e.target.value)}
            placeholder="Empirical rejection rationale (e.g. Excessive JVM heap overhead for edge pods)"
            className="arcade-input w-full px-3 py-1.5 text-sm min-h-[36px] placeholder:text-muted"
          />
        </div>
      </form>
    </Modal>
  );
};
