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

  const [geminiModel, setGeminiModel] = useState('gemini-3.1-flash-lite');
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
      <div className="space-y-5 font-mono">
        <DemoDataBanner message="Workspace preferences and team settings interface. Role-based access control (RBAC) and enterprise SSO activate in Phase 3." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[2px] bg-[#131720] border border-[#262F3E]">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-amber-400 flex items-center justify-center shrink-0">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight uppercase">
                  Workspace Governance
                </h1>
                <span className="text-[10px] font-mono font-bold text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-[2px] bg-amber-950/20">
                  SYSTEM POLICIES
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                Configure decision governance policies, AI Council models, and team review roles.
              </p>
            </div>
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={<Save className="h-3.5 w-3.5" />}
            onClick={() => handleSave('Workspace Settings')}
          >
            SAVE PREFERENCES
          </Button>
        </div>

        {savedNotice && (
          <div className="p-3 rounded-[2px] bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 font-mono text-xs">
            [ SAVED ]: {savedNotice}
          </div>
        )}

        {/* Settings Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#262F3E] pb-2 text-xs overflow-x-auto">
          <button
            onClick={() => setActiveTab('team')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'team'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 01 TEAM REVIEWERS ({teamMembers.length}) ]
          </button>
          <button
            onClick={() => setActiveTab('ai')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'ai'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 02 GEMINI INQUEST ENGINE ]
          </button>
          <button
            onClick={() => setActiveTab('notifications')}
            className={`px-3 py-1.5 rounded-[2px] font-mono uppercase text-xs transition-colors ${
              activeTab === 'notifications'
                ? 'bg-[#161B26] text-amber-400 border border-amber-500/40 font-bold'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            [ 03 FORENSIC AUDIT ALERTS ]
          </button>
        </div>

        {/* TAB: TEAM */}
        {activeTab === 'team' && (
          <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#262F3E]">
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  [ ACTIVE ARCHITECTURAL REVIEWERS ]
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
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
                INVITE REVIEWER
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#262F3E] text-slate-500 font-mono text-[10px] uppercase">
                    <th className="py-2 px-3">[ NAME ]</th>
                    <th className="py-2 px-3">[ EMAIL ADDRESS ]</th>
                    <th className="py-2 px-3">[ ARCHITECTURAL ROLE ]</th>
                    <th className="py-2 px-3">[ STATUS ]</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262F3E]/60">
                  {teamMembers.map((member, idx) => (
                    <tr key={idx} className="hover:bg-[#161B26] transition-colors">
                      <td className="py-2.5 px-3 font-semibold text-white font-sans">{member.name}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-400 text-[11px]">{member.email}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-amber-400 text-[11px]">{member.role}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant={member.status === 'Active' ? 'success' : 'neutral'} size="sm">
                          {member.status === 'Active' ? '[ ACTIVE ]' : '[ INVITED ]'}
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
          <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4 text-xs font-mono">
            <div className="pb-3 border-b border-[#262F3E]">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                [ GOOGLE GEMINI SDK ENGINE PARAMETERS ]
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
                Model configurations for Historian, Evidence Analyst, Risk Analyst, and Strategist agents.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5 uppercase">
                  [ PRIMARY FOUNDATION MODEL ]
                </label>
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="w-full px-3 py-2 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] text-slate-100 focus:outline-none focus:border-amber-400 font-mono text-xs"
                >
                  <option value="gemini-3.1-flash-lite">Google Gemini 3.1 Flash-Lite (Active Verified Backend Model)</option>
                  <option value="gemini-1.5-pro">Google Gemini 1.5 Pro (2M Context Deep Reasoning)</option>
                  <option value="gemini-1.5-flash">Google Gemini 1.5 Flash (High-Throughput)</option>
                  <option value="gemini-2.0-flash">Google Gemini 2.0 Flash (Next-Gen Preview)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1.5 uppercase">
                  [ SAMPLING TEMPERATURE: {temperature} ]
                </label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-amber-400"
                />
                <span className="text-[10px] text-slate-500 font-sans block mt-1">
                  Lower values (0.1 - 0.2) ensure deterministic empirical citations and strict JSON schema output.
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-[2px] bg-[#0D0F14] border border-[#262F3E] space-y-1">
              <span className="font-mono text-amber-400 text-xs font-bold">
                [ STRUCTURED OUTPUT VALIDATION DIRECTIVE ]
              </span>
              <p className="text-slate-300 leading-relaxed text-[11px] font-sans">
                Enforces strict TypeScript JSON schemas via `@google/genai` SDK. Hallucinated schemas or ungrounded citations automatically fail council execution pipelines.
              </p>
            </div>
          </div>
        )}

        {/* TAB: NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <div className="rounded-[2px] border border-[#262F3E] bg-[#131720] p-4 space-y-4 text-xs font-mono">
            <div className="pb-3 border-b border-[#262F3E]">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                [ FORENSIC INQUEST ALERT RULES ]
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 font-sans">
                Automated alerts triggered when empirical benchmarks or post-mortems conflict with decisions.
              </p>
            </div>

            <div className="space-y-2.5">
              {[
                { title: 'Contradiction Alerts', desc: 'Notify immediately when an unverified assumption conflicts with a historical incident RCA.', checked: true },
                { title: 'Evidence Invalidation', desc: 'Alert reviewers when a benchmark is older than 180 days or underlying cluster specs change.', checked: true },
                { title: 'Council Consensus Quorum', desc: 'Ping lead architect when all 4 council agents achieve unanimous endorsement.', checked: false },
              ].map((rule, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-[2px] bg-[#0D0F14] border border-[#262F3E]"
                >
                  <div className="space-y-0.5 max-w-xl">
                    <p className="font-bold text-slate-200">{rule.title}</p>
                    <p className="text-[11px] text-slate-400 font-sans">{rule.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    defaultChecked={rule.checked}
                    className="h-4 w-4 rounded-[2px] accent-amber-400 bg-slate-900 border-slate-700"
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
