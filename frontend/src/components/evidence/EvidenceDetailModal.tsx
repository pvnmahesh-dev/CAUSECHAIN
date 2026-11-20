'use client';

import React from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { EvidenceItem } from '@/types';
import { Badge } from '@/components/common/Badge';
import { Link2, Hash, FileText, CheckCircle2, AlertOctagon, Download } from 'lucide-react';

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
      description={`Chain-of-Custody Exhibit ID: ${evidence.id} • ${evidence.fileName}`}
      maxWidth="xl"
      footer={
        <div className="flex items-center justify-between w-full font-mono text-xs">
          <span className="text-[10px] text-slate-400">
            RECORDED BY: {evidence.uploadedBy.name.toUpperCase()}
          </span>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close Specimen
          </Button>
        </div>
      }
    >
      <div className="space-y-3.5 font-mono text-xs">
        {/* Status Stamp & Meta */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              evidence.status === 'verified'
                ? 'emerald'
                : evidence.status === 'contradicted'
                ? 'crimson'
                : 'ochre'
            }
            size="sm"
            dot
          >
            {evidence.status}
          </Badge>
          <Badge variant="blueprint" size="sm">{evidence.type}</Badge>
          <span className="text-slate-400 text-[10px] ml-auto">
            COMMITTED: {evidence.uploadedAt}
          </span>
        </div>

        {/* Forensic Summary */}
        <div className="p-3.5 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1.5">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
            Artifact Forensic Analysis Summary
          </span>
          <p className="text-xs text-slate-200 leading-relaxed font-sans">{evidence.summary}</p>
        </div>

        {/* Verification & Payload Stats */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Empirical Confidence
            </span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-mono text-emerald-400">
                {evidence.confidenceScore}%
              </span>
              <span className="text-slate-400 text-[10px]">Corroborated</span>
            </div>
          </div>
          <div className="p-3 rounded-[3px] bg-[#161B26] border border-[#262F3E] space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Specimen Size
            </span>
            <div className="text-xl font-bold font-mono text-slate-200">{evidence.fileSize}</div>
          </div>
        </div>

        {/* Cryptographic SHA-256 Checksum */}
        <div className="p-2.5 rounded-[3px] bg-[#11151D] border border-[#262F3E] flex items-center gap-2 text-[11px] text-slate-300">
          <Hash className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="truncate">
            SHA-256: 8f4a21e7b99c836d50f3b432a2e46820c749e491fa122...
          </span>
        </div>

        {/* Linked Decisions */}
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1.5">
            Causal Decision Citations
          </span>
          <div className="flex flex-wrap gap-1.5">
            {evidence.linkedDecisionIds.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-amber-950/40 border border-amber-800/60 text-amber-300 font-mono text-xs font-bold"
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
