'use client';

import React from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { EvidenceItem } from '@/types';
import { Badge } from '@/components/common/Badge';
import { Link2, Hash } from 'lucide-react';

interface EvidenceDetailModalProps {
  evidence: EvidenceItem | null;
  onClose: () => void;
}

export const EvidenceDetailModal: React.FC<EvidenceDetailModalProps> = ({ evidence, onClose }) => {
  if (!evidence) return null;

  return (
    <Modal
      isOpen={!!evidence}
      onClose={onClose}
      title={evidence.title}
      description={`Evidence Artifact ID: ${evidence.id} • ${evidence.fileName}`}
      maxWidth="xl"
      footer={
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              evidence.status === 'verified'
                ? 'success'
                : evidence.status === 'contradicted'
                ? 'danger'
                : 'warning'
            }
            dot
          >
            {evidence.status}
          </Badge>
          <Badge variant="cyan">{evidence.type}</Badge>
          <span className="text-slate-400 font-mono text-[11px] ml-auto">
            Uploaded {evidence.uploadedAt}
          </span>
        </div>

        {/* Summary */}
        <div className="p-4 rounded-xl bg-[#0D1222] border border-[#273249] space-y-2">
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-semibold block">
            Artifact Forensic Summary
          </span>
          <p className="text-sm text-slate-200 leading-relaxed">{evidence.summary}</p>
        </div>

        {/* Verification & Metadata */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-[#0D1222] border border-[#273249] space-y-1">
            <span className="text-[10px] font-mono text-slate-400">Confidence Score</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold font-mono text-cyan-400">
                {evidence.confidenceScore}%
              </span>
              <span className="text-slate-400 text-[10px]">Empirical Validity</span>
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[#0D1222] border border-[#273249] space-y-1">
            <span className="text-[10px] font-mono text-slate-400">Payload Size</span>
            <div className="text-xl font-bold font-mono text-slate-200">{evidence.fileSize}</div>
          </div>
        </div>

        {/* Cryptographic Checksum Placeholder */}
        <div className="p-3 rounded-xl bg-[#0D1222] border border-[#273249] flex items-center gap-2 font-mono text-[11px] text-slate-400">
          <Hash className="h-4 w-4 text-cyan-400 shrink-0" />
          <span className="truncate">
            SHA-256: 8f4a21e7b99c836d50f3b432a2e46820c749e491fa122...
          </span>
        </div>

        {/* Linked Decisions */}
        <div>
          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-semibold block mb-2">
            Linked Architectural Decisions
          </span>
          <div className="flex flex-wrap gap-2">
            {evidence.linkedDecisionIds.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-950/40 border border-cyan-800/40 text-cyan-300 font-mono text-xs"
              >
                <Link2 className="h-3 w-3" />
                <span>{id.toUpperCase()}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};
