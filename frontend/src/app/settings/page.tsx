'use client';

import React, { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Settings, Plus, Save } from 'lucide-react';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'team' | 'ai' | 'notifications' | 'workspace'>('team');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [geminiModel, setGeminiModel] = useState('gemini-1.5-pro');
  const [temperature, setTemperature] = useState(0.2);

  const [teamMembers, setTeamMembers] = useState([
    { name: 'Alex Rivera', email: 'alex.rivera@causechain.internal', role: 'Lead Architect', status: 'Active' },
    { name: 'Elena Rostova', email: 'elena.rostova@causechain.internal', role: 'Staff Engineer', status: 'Active' },
    { name: 'Marcus Vance', email: 'marcus.vance@causechain.internal', role: 'Principal Security Officer', status: 'Active' },
    { name: 'Sarah Chen', email: 'sarah.chen@causechain.internal', role: 'AI Platform Lead', status: 'Active' },
    { name: 'David Kim', email: 'david.kim@causechain.internal', role: 'Lead DBA', status: 'Active' },
  ]);

  const handleSave = (section: string) => {
    setSavedNotice(`Preferences for ${section} successfully saved in local state.`);
    setTimeout(() => setSavedNotice(null), 3500);
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <DemoDataBanner message="Workspace preferences and team settings interface. Role-based access control (RBAC) and enterprise SSO activate in Phase 3." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-cyan-950/60 border border-cyan-800/60 flex items-center justify-center text-cyan-400">
                <Settings className="h-4 w-4" />
              </div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">
                Team &amp; Workspace Settings
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Configure decision governance policies, AI Council models, and team review roles.
            </p>
          </div>

          <Button
            variant="cyan"
            size="sm"
            icon={<Save className="h-4 w-4" />}
            onClick={() => handleSave('Workspace Settings')}
          >
            Save Changes
          </Button>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 font-mono text-xs">
            {savedNotice}
          </div>
        )}

        {/* Settings Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#273249] pb-3 text-xs overflow-x-auto">
          <button
            onClick={() => setActiveTab('team')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              activeTab === 'team'
                ? 'bg-cyan-950 text-cyan-300 border border-cyan-800/60'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Team &amp; Reviewers ({teamMembers.length})
          </button>
          <button
            onClick={() => setActiveTab('ai')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              activeTab === 'ai'
                ? 'bg-cyan-950 text-cyan-300 border border-cyan-800/60'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            AI Council Engine Config
          </button>
          <button
            onClick={() => setActiveTab('notifications')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              activeTab === 'notifications'
                ? 'bg-cyan-950 text-cyan-300 border border-cyan-800/60'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Forensic Alerts &amp; Notifications
          </button>
        </div>

        {/* TAB: TEAM */}
        {activeTab === 'team' && (
          <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#273249]">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">Active Reviewers</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Members authorized to endorse decisions and sign off on architectural consensus.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setTeamMembers([
                    ...teamMembers,
                    {
                      name: 'Jordan Lee',
                      email: 'jordan.lee@causechain.internal',
                      role: 'Senior Staff SRE',
                      status: 'Invited',
                    },
                  ])
                }
              >
                Invite Reviewer
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#273249] text-slate-400 font-mono text-[11px] uppercase">
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Email Address</th>
                    <th className="py-2.5 px-3">Architectural Role</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#273249]/50">
                  {teamMembers.map((member, idx) => (
                    <tr key={idx} className="hover:bg-[#141C32] transition-colors">
                      <td className="py-3 px-3 font-semibold text-white">{member.name}</td>
                      <td className="py-3 px-3 font-mono text-slate-300">{member.email}</td>
                      <td className="py-3 px-3">
                        <span className="font-mono text-cyan-400">{member.role}</span>
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={member.status === 'Active' ? 'success' : 'neutral'} size="sm">
                          {member.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: AI ENGINE CONFIG */}
        {activeTab === 'ai' && (
          <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-6 shadow-xl space-y-5 text-xs">
            <div className="pb-3 border-b border-[#273249]">
              <h3 className="text-base font-bold text-white tracking-tight">
                Google Gemini API Engine Parameters
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Model configurations for Historian, Evidence Analyst, Risk Analyst, and Strategist agents.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Primary Foundation Model
                </label>
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-slate-100 focus:outline-none focus:border-cyan-400 font-mono"
                >
                  <option value="gemini-1.5-pro">Google Gemini 1.5 Pro (Recommended - 2M Context)</option>
                  <option value="gemini-1.5-flash">Google Gemini 1.5 Flash (High Throughput)</option>
                  <option value="gemini-2.0-flash">Google Gemini 2.0 Flash (Next-Gen Preview)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Sampling Temperature ({temperature})
                </label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400"
                />
                <span className="text-[10px] text-slate-400">
                  Lower values (0.1 - 0.2) ensure deterministic empirical citations and strict JSON schema output.
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#0D1222] border border-[#273249] space-y-1">
              <span className="font-mono text-cyan-400 text-xs font-bold">
                Structured Output Validation Directive
              </span>
              <p className="text-slate-300 leading-relaxed text-[11px]">
                Enforces strict TypeScript JSON schemas via `@google/genai` SDK. Hallucinated schemas or ungrounded citations automatically fail council execution pipelines.
              </p>
            </div>
          </div>
        )}

        {/* TAB: NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-6 shadow-xl space-y-4 text-xs">
            <div className="pb-3 border-b border-[#273249]">
              <h3 className="text-base font-bold text-white tracking-tight">Forensic Alert Rules</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Automated alerts triggered when empirical benchmarks or post-mortems conflict with decisions.
              </p>
            </div>

            <div className="space-y-3">
              {[
                { title: 'Contradiction Alerts', desc: 'Notify immediately when an unverified assumption conflicts with a historical incident RCA.', checked: true },
                { title: 'Evidence Invalidation', desc: 'Alert reviewers when a benchmark is older than 180 days or underlying cluster specs change.', checked: true },
                { title: 'Council Consensus Quorum', desc: 'Ping lead architect when all 4 council agents achieve unanimous endorsement.', checked: false },
              ].map((rule, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-[#0D1222] border border-[#273249]"
                >
                  <div className="space-y-0.5 max-w-xl">
                    <p className="font-semibold text-slate-200">{rule.title}</p>
                    <p className="text-[11px] text-slate-400">{rule.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    defaultChecked={rule.checked}
                    className="h-4 w-4 rounded accent-cyan-400 bg-slate-800 border-slate-700"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
