'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Project } from '@/types';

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
          role: 'Architect',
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
      title="Create Decision Intelligence Workspace"
      description="Initialize a dedicated archaeological workspace to track decisions and evidence."
      maxWidth="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="cyan" onClick={handleSubmit} disabled={!name.trim()} type="submit">
            Initialize Project
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Project Name <span className="text-rose-400">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Distributed Token Invalidation Protocol"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Domain Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 focus:outline-none focus:border-cyan-400"
          >
            <option value="Architecture & Infrastructure">Architecture & Infrastructure</option>
            <option value="Database & Storage">Database & Storage</option>
            <option value="Security & Auth">Security & Auth</option>
            <option value="AI Platform & LLMs">AI Platform & LLMs</option>
            <option value="Data Pipelines & Streaming">Data Pipelines & Streaming</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Scope & Objectives
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the architectural mission and core boundaries."
            className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Tags (comma separated)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="p-2.5 rounded-xl bg-[#080B16] border border-[#273249] text-[11px] text-slate-400 font-mono">
          Note: Workspace initialized for active UI session. Permanent PostgreSQL & Mongo persistence activates in Phase 3.
        </div>
      </form>
    </Modal>
  );
};

