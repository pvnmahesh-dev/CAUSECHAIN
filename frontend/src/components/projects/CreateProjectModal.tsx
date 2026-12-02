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
        <div className="flex items-center justify-end gap-2.5 font-body text-xs">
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
            {isSubmitting ? 'Initializing…' : 'Initialize Workspace'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 font-body text-sm">
        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2 p-3 rounded-none bg-paper border-2 border-crt-r text-crt-r text-xs font-bold"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div>
          <label htmlFor="project-name-input" className="block text-xs font-bold text-ink mb-1.5">
            Workspace name <span className="text-accent">*</span>
          </label>
          <input
            id="project-name-input"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ingress Gateway & Zero-Trust Mesh"
            className="arcade-input w-full px-3 py-2 text-sm min-h-[38px] placeholder:text-muted"
          />
        </div>

        <div>
          <label htmlFor="project-category-select" className="block text-xs font-bold text-ink mb-1.5">
            Bounded context domain
          </label>
          <select
            id="project-category-select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="arcade-input w-full px-3 py-2 text-sm min-h-[38px]"
          >
            <option value="Architecture & Infrastructure">Architecture &amp; Infrastructure</option>
            <option value="Database & Storage">Database &amp; Storage</option>
            <option value="Security & Auth">Security &amp; Auth</option>
            <option value="AI Platform">AI Platform</option>
            <option value="Data Pipeline">Data Pipeline</option>
          </select>
        </div>

        <div>
          <label htmlFor="project-description-input" className="block text-xs font-bold text-ink mb-1.5">
            System scope description
          </label>
          <textarea
            id="project-description-input"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the architectural boundaries, microservices, and operational domain covered by this workspace..."
            className="arcade-input w-full px-3 py-2 text-sm leading-relaxed placeholder:text-muted"
          />
        </div>

        <div>
          <label htmlFor="project-tags-input" className="block text-xs font-bold text-ink mb-1.5">
            Technology boundary tags (comma-separated)
          </label>
          <input
            id="project-tags-input"
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="PostgreSQL, Envoy, Redis, Kafka"
            className="arcade-input w-full px-3 py-2 text-sm min-h-[38px] placeholder:text-muted"
          />
        </div>
      </form>
    </Modal>
  );
};
