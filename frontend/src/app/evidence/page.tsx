'use client';

import React, { useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { EvidenceUploadZone } from '@/components/evidence/EvidenceUploadZone';
import { EvidenceDetailModal } from '@/components/evidence/EvidenceDetailModal';
import { Badge } from '@/components/common/Badge';
import { DEMO_EVIDENCE } from '@/data/mockData';
import { EvidenceItem, EvidenceType } from '@/types';
import {
  Archive,
  Search,
  FileText,
  FileSpreadsheet,
  FileCode,
  ChevronRight,
} from 'lucide-react';

export default function EvidenceVaultPage() {
  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>(DEMO_EVIDENCE);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const verifiedCount = evidenceItems.filter((item) => item.status === 'verified').length;
  const verifiedPct = Math.round((verifiedCount / (evidenceItems.length || 1)) * 100);

  const getFileIcon = (type: EvidenceType) => {
    switch (type) {
      case 'benchmark':
      case 'metrics_snapshot':
        return <FileSpreadsheet className="h-5 w-5 text-cyan-400" />;
      case 'security_audit':
      case 'architecture_rfc':
        return <FileText className="h-5 w-5 text-violet-400" />;
      default:
        return <FileCode className="h-5 w-5 text-amber-400" />;
    }
  };

  const filteredEvidence = evidenceItems.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.fileName.toLowerCase().includes(search.toLowerCase()) ||
      item.summary.toLowerCase().includes(search.toLowerCase());
    const matchesType = typeFilter === 'all' || item.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const handleUploaded = (newItem: EvidenceItem) => {
    setEvidenceItems([newItem, ...evidenceItems]);
    setSelectedEvidence(newItem);
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <DemoDataBanner message="Evidence Vault indexing empirical benchmarks, security audits, and telemetry traces. Document extraction hooks activate in Phase 3." />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-cyan-950/60 border border-cyan-800/60 flex items-center justify-center text-cyan-400">
                <Archive className="h-4 w-4" />
              </div>
              <h1 className="text-2xl font-extrabold text-white tracking-tight">Evidence Vault</h1>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Centralized repository of empirical proof corroborating or challenging architectural decisions.
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-slate-300">
            <span className="text-cyan-400 font-bold">{evidenceItems.length} Artifacts</span>
            <span>&bull;</span>
            <span className="text-emerald-400 font-bold">{verifiedPct}% Verified</span>
          </div>
        </div>

        {/* Drag-and-drop Upload Zone */}
        <EvidenceUploadZone onUploaded={handleUploaded} />

        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl border border-[#273249] bg-[#11182A]">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] w-full sm:w-80">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search evidence artifacts by title or filename..."
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {/* Type filter */}
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
            >
              <option value="all">All Artifact Types</option>
              <option value="benchmark">Benchmarks</option>
              <option value="security_audit">Security Audits</option>
              <option value="metrics_snapshot">Metrics Snapshots</option>
              <option value="meeting_transcript">Meeting Post-Mortems</option>
            </select>

            {/* Status filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0D1222] border border-[#273249] text-xs text-slate-200 focus:outline-none focus:border-cyan-400 font-mono"
            >
              <option value="all">All Verification States</option>
              <option value="verified">Verified (Corroborated)</option>
              <option value="contradicted">Contradicted</option>
              <option value="pending_analysis">Pending Analysis</option>
            </select>
          </div>
        </div>

        {/* Evidence List */}
        <div className="space-y-3">
          {filteredEvidence.map((item) => (
            <div
              key={item.id}
              onClick={() => setSelectedEvidence(item)}
              className="p-5 rounded-2xl border border-[#273249] bg-[#11182A] hover:border-slate-500 hover:bg-[#141C32] transition-all duration-150 cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 group"
            >
              <div className="flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-[#172036] border border-[#273249] flex items-center justify-center shrink-0 mt-0.5">
                  {getFileIcon(item.type)}
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-cyan-400">
                      {item.fileName}
                    </span>
                    <Badge
                      variant={
                        item.status === 'verified'
                          ? 'success'
                          : item.status === 'contradicted'
                          ? 'danger'
                          : 'warning'
                      }
                      size="sm"
                      dot
                    >
                      {item.status}
                    </Badge>
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-[#0D1222] text-slate-400 border border-[#273249]">
                      {item.type}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-white group-hover:text-cyan-300 transition-colors">
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-300 leading-relaxed max-w-3xl line-clamp-2">
                    {item.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-slate-400">
                    <span>Size: {item.fileSize}</span>
                    <span>&bull;</span>
                    <span>Uploaded {item.uploadedAt} by {item.uploadedBy.name}</span>
                    <span>&bull;</span>
                    <span className="text-cyan-400">
                      Linked to {item.linkedDecisionIds.join(', ').toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right column: Confidence Score & Inspect */}
              <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center shrink-0 gap-2 border-t md:border-t-0 pt-3 md:pt-0 border-[#273249]">
                <div className="text-right">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">
                    Confidence
                  </span>
                  <span className="font-mono text-lg font-bold text-emerald-400">
                    {item.confidenceScore}%
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-cyan-400 group-hover:translate-x-0.5 transition-transform font-semibold">
                  <span>Inspect Artifact</span>
                  <ChevronRight className="h-4 w-4" />
                </div>
              </div>
            </div>
          ))}

          {filteredEvidence.length === 0 && (
            <div className="p-12 text-center text-slate-400 bg-[#11182A] rounded-2xl border border-[#273249]">
              No evidence artifacts matched the query.
            </div>
          )}
        </div>

        {/* Evidence Detail Modal */}
        <EvidenceDetailModal
          evidence={selectedEvidence}
          onClose={() => setSelectedEvidence(null)}
        />
      </div>
    </AppLayout>
  );
}
