'use client';

import React, { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { EvidenceUploadZone } from '@/components/evidence/EvidenceUploadZone';
import { EvidenceDetailModal } from '@/components/evidence/EvidenceDetailModal';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DEMO_EVIDENCE } from '@/data/mockData';
import { EvidenceItem, EvidenceType } from '@/types';
import { fetchProjects, fetchProjectEvidence } from '@/services/api';
import {
  Archive,
  Search,
  FileText,
  FileSpreadsheet,
  FileCode,
  ShieldCheck,
  ChevronRight,
  Hash,
  Download,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';

export default function EvidenceVaultPage() {
  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>(DEMO_EVIDENCE);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isLiveSource, setIsLiveSource] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadEvidence() {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const res = await fetchProjectEvidence(projects[0].id);
          if (isMounted && res.evidence && res.evidence.length > 0) {
            setEvidenceItems(res.evidence);
            setIsLiveSource(true);
          }
        }
      } catch {
        // Fallback to DEMO_EVIDENCE
      }
    }
    loadEvidence();
    return () => {
      isMounted = false;
    };
  }, []);

  const verifiedCount = evidenceItems.filter((item) => item.status === 'verified').length;
  const verifiedPct = Math.round((verifiedCount / (evidenceItems.length || 1)) * 100);
  const contradictedCount = evidenceItems.filter((item) => item.status === 'contradicted').length;

  const getFileIcon = (type: EvidenceType) => {
    switch (type) {
      case 'benchmark':
      case 'metrics_snapshot':
        return <FileSpreadsheet className="h-4 w-4 text-emerald-400" />;
      case 'security_audit':
      case 'architecture_rfc':
        return <FileText className="h-4 w-4 text-amber-400" />;
      default:
        return <FileCode className="h-4 w-4 text-blue-400" />;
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
      <div className="space-y-4 font-mono">
        {isLiveSource ? (
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-[3px] bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs font-mono">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              <strong>LIVE EVIDENCE REPOSITORY:</strong> Connected to MongoDB audit vault with PostgreSQL decision references.
            </span>
          </div>
        ) : (
          <DemoDataBanner message="Evidence Vault indexing empirical benchmarks, security audits, and telemetry traces. Document extraction hooks active." />
        )}

        {/* Header & Depository Metrics Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1 border-b border-[#262F3E]">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-[2px] bg-emerald-500 text-slate-950 flex items-center justify-center font-bold text-xs">
                <Archive className="h-3.5 w-3.5" />
              </div>
              <h1 className="text-xl font-bold text-white tracking-tight font-sans">
                Empirical Evidence Vault
              </h1>
              <span className="text-xs text-slate-400 font-mono">
                ({evidenceItems.length} Chain Exhibits)
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Cryptographically verified repository of telemetry logs, benchmarks, and security audits backing decisions.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="text-emerald-400 font-bold">{verifiedPct}% Corroborated</span>
            <span className="text-[#3E4C63]">&bull;</span>
            <span className={contradictedCount > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'}>
              {contradictedCount} Contradictions
            </span>
          </div>
        </div>

        {/* Forensic Ingestion Bay */}
        <EvidenceUploadZone onUploaded={handleUploaded} />

        {/* Search & Filter Bar */}
        <div className="p-3 rounded-[3px] border border-[#262F3E] bg-[#131720] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] w-full sm:w-80">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search evidence exhibits by filename or title..."
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
            >
              <option value="all">All Classifications</option>
              <option value="benchmark">Benchmarks</option>
              <option value="metrics_snapshot">Metrics Snapshot</option>
              <option value="security_audit">Security Audits</option>
              <option value="architecture_rfc">Architecture RFCs</option>
              <option value="pr_diff">PR Diffs</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-200 focus:outline-none focus:border-amber-400 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="pending_analysis">Pending Analysis</option>
              <option value="contradicted">Contradicted</option>
              <option value="unverified">Unverified</option>
            </select>
          </div>
        </div>

        {/* Chain-of-Custody Archive Table */}
        <div className="rounded-[4px] border border-[#262F3E] bg-[#131720] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#161B26] border-b border-[#262F3E] text-[10px] text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="p-3">Exhibit / File Specimen</th>
                  <th className="p-3">Classification</th>
                  <th className="p-3">Empirical Status</th>
                  <th className="p-3">Confidence</th>
                  <th className="p-3">Cited In</th>
                  <th className="p-3">Date Committed</th>
                  <th className="p-3 text-right">Inspection</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262F3E]">
                {filteredEvidence.length > 0 ? (
                  filteredEvidence.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedEvidence(item)}
                      className="hover:bg-[#181F2B] cursor-pointer transition-colors"
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-7 w-7 rounded-[2px] bg-[#161B26] border border-[#262F3E] flex items-center justify-center shrink-0">
                            {getFileIcon(item.type)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-100 font-sans">{item.title}</p>
                            <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                              {item.fileName} &bull; {item.fileSize}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="p-3">
                        <span className="text-[10px] px-1.5 py-0.2 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-slate-300 uppercase">
                          {item.type.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="p-3">
                        <Badge
                          variant={
                            item.status === 'verified'
                              ? 'emerald'
                              : item.status === 'contradicted'
                              ? 'crimson'
                              : 'ochre'
                          }
                          size="sm"
                          dot
                        >
                          {item.status.replace('_', ' ')}
                        </Badge>
                      </td>

                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-bold ${
                              item.confidenceScore >= 90
                                ? 'text-emerald-400'
                                : item.confidenceScore >= 70
                                ? 'text-amber-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {item.confidenceScore}%
                          </span>
                          <span className="text-slate-500 text-[10px]">valid</span>
                        </div>
                      </td>

                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {item.linkedDecisionIds.map((decId) => (
                            <span
                              key={decId}
                              className="text-[10px] font-bold text-amber-400 bg-amber-950/40 px-1 py-0.2 rounded-[2px] border border-amber-800/60"
                            >
                              {decId.toUpperCase()}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="p-3 text-[10px] text-slate-400">{item.uploadedAt}</td>

                      <td className="p-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<ChevronRight className="h-3.5 w-3.5" />}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 text-xs">
                      No evidence artifacts match your search query.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Evidence Specimen Detail Modal */}
        <EvidenceDetailModal
          evidence={selectedEvidence}
          onClose={() => setSelectedEvidence(null)}
        />
      </div>
    </AppLayout>
  );
}
