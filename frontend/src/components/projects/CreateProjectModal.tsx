'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Project } from '@/types';
import { FolderGit2 } from 'lucide-react';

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
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Architecture & Infrastructure');
  const [tagsInput, setTagsInput] = useState('PostgreSQL, Distributed, High-Availability');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newProject: Project = {
      id: `proj-${Date.now()}`,
      name,
      description,
      category,
      status: 'active',
      owner: {
        name: 'Alex Rivera',
        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
      },
      teamMembers: [
        {
          name: 'Alex Rivera',
          avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
          role: 'Lead Architect',
        },
      ],
      decisionCount: 1,
      evidenceCount: 0,
      healthScore: 100,
      lastActivity: 'Just now',
      tags: tagsInput.split(',').map((t) => t.trim()).filter(Boolean),
    };

    onCreated(newProject);
    onClose();
    setName('');
    setDescription('');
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
          <Button variant="outline" size="sm" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="ochre" size="sm" onClick={handleSubmit} disabled={!name.trim()} type="submit">
            Initialize Workspace
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 font-mono text-xs">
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
