'use client';

import React, { useState, useEffect } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DemoDataBanner } from '@/components/common/DemoDataBanner';
import { EvidenceUploadZone } from '@/components/evidence/EvidenceUploadZone';
import { EvidenceDetailModal } from '@/components/evidence/EvidenceDetailModal';
import { Badge } from '@/components/common/Badge';
import { DEMO_EVIDENCE } from '@/data/mockData';
import { EvidenceItem, EvidenceType } from '@/types';
import { fetchProjects, fetchProjectEvidence } from '@/services/api';
import {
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
        return <FileSpreadsheet className="h-4 w-4 text-accent-2 shrink-0" aria-hidden="true" />;
      case 'security_audit':
      case 'architecture_rfc':
        return <FileText className="h-4 w-4 text-accent shrink-0" aria-hidden="true" />;
      default:
        return <FileCode className="h-4 w-4 text-crt-c shrink-0" aria-hidden="true" />;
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
      <div className="space-y-5 font-body">
        {isLiveSource ? (
          <div
            role="status"
            className="arcade-well flex items-center gap-3 px-4 py-2.5 border-2 border-accent-2 text-xs text-ink-2"
          >
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-none bg-accent-2 shrink-0" />
            <span>
              <strong className="text-accent-2">Live evidence repository:</strong> Connected to MongoDB audit vault with PostgreSQL decision references.
            </span>
          </div>
        ) : (
          <DemoDataBanner message="Evidence Vault indexing empirical benchmarks, security audits, and telemetry traces. Document extraction hooks active." />
        )}

        {/* Arcade Evidence Masthead */}
        <section
          aria-labelledby="evidence-heading"
          className="arcade-well arcade-crt-grille p-4 sm:p-5 bg-paper-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <div className="flex flex-wrap items-baseline gap-3">
              <h1
                id="evidence-heading"
                className="arcade-rgb-split text-2xl sm:text-[2.074rem] leading-[1.02] text-ink"
              >
                Evidence Vault
              </h1>
              <span className="text-xs font-bold num px-2 py-0.5 rounded-none bg-paper border border-rule text-accent-2 whitespace-nowrap">
                {evidenceItems.length} exhibits
              </span>
            </div>
            <p className="text-sm text-ink-2 mt-1.5 max-w-2xl">
              Cryptographically verified repository of telemetry logs, benchmarks, and security audits backing decisions.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-4 sm:gap-5 shrink-0 num">
            <div className="flex items-baseline gap-2.5">
              <span className="arcade-figure text-[40px] leading-none text-accent-2">
                {verifiedPct}%
              </span>
              <span className="text-xs font-bold text-ink-2">corroborated</span>
            </div>

            <div className="sm:pl-5 sm:border-l-2 sm:border-rule">
              <span
                className={`text-sm font-black block ${
                  contradictedCount > 0 ? 'text-crt-r' : 'text-ink-2'
                }`}
              >
                {contradictedCount} contradictions
              </span>
              <span className="text-xs text-muted font-bold">
                {verifiedCount} of {evidenceItems.length} verified
              </span>
            </div>
          </div>
        </section>

        {/* Forensic Ingestion Bay */}
        <EvidenceUploadZone onUploaded={handleUploaded} />

        {/* Search & Filter Bar */}
        <div className="arcade-well p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="relative w-full md:w-80">
            <Search
              className="h-3.5 w-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="evidence-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search evidence exhibits by filename or title"
              placeholder="Search exhibits by filename, title, or summary…"
              className="arcade-input w-full min-h-[36px] pl-9 pr-3 py-1.5 text-xs text-ink placeholder:text-muted"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <select
              id="evidence-type-filter"
              aria-label="Filter evidence by classification"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
            >
              <option value="all">All Classifications</option>
              <option value="benchmark">Benchmarks</option>
              <option value="metrics_snapshot">Metrics Snapshot</option>
              <option value="security_audit">Security Audits</option>
              <option value="architecture_rfc">Architecture RFCs</option>
              <option value="pr_diff">PR Diffs</option>
            </select>

            <select
              id="evidence-status-filter"
              aria-label="Filter evidence by verification status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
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
        <div className="arcade-well overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-body">
              <thead>
                <tr className="bg-paper border-b-2 border-rule text-xs font-bold text-ink-2">
                  <th className="py-2.5 px-3 whitespace-nowrap">Exhibit specimen</th>
                  <th className="py-2.5 px-3 whitespace-nowrap hidden md:table-cell">Classification</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Empirical status</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-right">Confidence</th>
                  <th className="py-2.5 px-3 whitespace-nowrap hidden lg:table-cell">Cited in</th>
                  <th className="py-2.5 px-3 whitespace-nowrap hidden sm:table-cell">Committed</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {filteredEvidence.length > 0 ? (
                  filteredEvidence.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedEvidence(item)}
                      className="arcade-cursor-row group cursor-pointer"
                    >
                      <td className="py-3 px-3 min-w-[170px] max-w-md">
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5">{getFileIcon(item.type)}</span>
                          <div className="min-w-0">
                            <p className="font-bold text-ink group-hover:text-accent-ink truncate">
                              {item.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted group-hover:text-accent-ink/80 mt-0.5 font-mono">
                              <span className="truncate max-w-[200px]">{item.fileName}</span>
                              <span className="border-l border-rule group-hover:border-accent-ink/40 pl-2 num">
                                {item.fileSize}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap hidden md:table-cell">
                        <span className="text-xs px-2 py-0.5 rounded-none bg-paper group-hover:bg-accent-ink border border-rule group-hover:border-accent-ink text-ink-2 group-hover:text-accent-2 font-bold">
                          {item.type.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge
                          variant={
                            item.status === 'verified'
                              ? 'emerald'
                              : item.status === 'contradicted'
                              ? 'crimson'
                              : 'ochre'
                          }
                          size="sm"
                          dot={false}
                          className="group-hover:!bg-paper"
                        >
                          {item.status.replace('_', ' ')}
                        </Badge>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right num">
                        <span
                          className={`font-bold group-hover:text-accent-ink ${
                            item.confidenceScore >= 90
                              ? 'text-accent-2'
                              : item.confidenceScore >= 70
                              ? 'text-accent'
                              : 'text-crt-r'
                          }`}
                        >
                          {item.confidenceScore}%
                        </span>
                      </td>

                      <td className="py-3 px-3 hidden lg:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {item.linkedDecisionIds.map((decId) => (
                            <span
                              key={decId}
                              className="text-xs font-mono font-bold text-accent group-hover:text-accent-2 bg-paper group-hover:bg-accent-ink px-1.5 py-0.5 rounded-none border border-accent group-hover:border-accent-ink"
                            >
                              {decId}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-xs text-muted group-hover:text-accent-ink whitespace-nowrap hidden sm:table-cell num">
                        {item.uploadedAt}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEvidence(item);
                          }}
                          className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-none border border-rule group-hover:border-accent-ink bg-paper-3 group-hover:bg-accent-ink text-ink group-hover:text-accent-2 font-bold text-xs focus-visible:outline-2 focus-visible:outline-focus"
                        >
                          <span>Inspect</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted text-sm">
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
