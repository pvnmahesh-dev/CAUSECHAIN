'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Project } from '@/types';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { createProject } from '@/services/api';
import { useAuth } from '@/lib/auth/authContext';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newProject: Project) => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { isAuthenticated, user } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Architecture & Infrastructure');
  const [tagsInput, setTagsInput] = useState('PostgreSQL, Distributed, High-Availability');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (isAuthenticated) {
        // Authenticated live creation via backend REST endpoint
        const created = await createProject({
          name: name.trim(),
          description: description.trim(),
          category,
        });
        onCreated(created);
      } else {
        // Unauthenticated demo fallback
        const newProject: Project = {
          id: `proj-${Date.now()}`,
          name: name.trim(),
          description: description.trim(),
          category,
          status: 'active',
          owner: {
            name: user?.name || 'Alex Rivera',
            avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
          },
          teamMembers: [
            {
              name: user?.name || 'Alex Rivera',
              avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
              role: 'Lead Architect',
            },
          ],
          decisionCount: 0,
          evidenceCount: 0,
          healthScore: 100,
          lastActivity: 'Just now',
          tags: tagsInput.split(',').map((t) => t.trim()).filter(Boolean),
        };
        onCreated(newProject);
      }
      onClose();
      setName('');
      setDescription('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize workspace in live database';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Initialize Architectural Workspace"
      description="Create a bounded system context to isolate decision graphs, empirical evidence, and blast radius modeling."
      maxWidth="lg"
      footer={
        <div className="flex items-center justify-end gap-2 font-mono text-xs">
          <Button variant="outline" size="sm" onClick={onClose} type="button" disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            variant="ochre"
            size="sm"
            onClick={handleSubmit}
            disabled={!name.trim() || isSubmitting}
            type="submit"
            icon={isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined}
          >
            {isSubmitting ? 'Initializing...' : 'Initialize Workspace'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 font-mono text-xs">
        {errorMessage && (
          <div className="flex items-center gap-2 p-2.5 rounded-[3px] bg-rose-950/40 border border-rose-800 text-rose-300 text-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}
        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            Workspace Name <span className="text-amber-400">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ingress Gateway &amp; Zero-Trust Mesh"
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            Bounded Context Domain
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 focus:outline-none focus:border-amber-400 text-xs"
          >
            <option value="Architecture &amp; Infrastructure">Architecture &amp; Infrastructure</option>
            <option value="Database &amp; Storage">Database &amp; Storage</option>
            <option value="Security &amp; Auth">Security &amp; Auth</option>
            <option value="AI Platform">AI Platform</option>
            <option value="Data Pipeline">Data Pipeline</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            System Scope Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the architectural boundaries, microservices, and operational domain covered by this workspace..."
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs leading-relaxed"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
            Technology Boundary Tags (comma-separated)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="PostgreSQL, Envoy, Redis, Kafka"
            className="w-full px-3 py-2 rounded-[3px] bg-[#161B26] border border-[#262F3E] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 text-xs"
          />
        </div>
      </form>
    </Modal>
  );
};
