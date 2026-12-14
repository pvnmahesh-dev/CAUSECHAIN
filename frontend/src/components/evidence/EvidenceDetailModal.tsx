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
      description={`Chain-of-custody exhibit ${evidence.id} (${evidence.fileName})`}
      maxWidth="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full font-body text-xs">
          <span className="text-ink-2">
            <strong className="text-muted">Recorded by:</strong> {evidence.uploadedBy.name}
          </span>
          <Button variant="outline" size="sm" className="min-h-[36px]" onClick={onClose}>
            Close Specimen
          </Button>
        </div>
      }
    >
      <div className="space-y-4 font-body text-sm text-ink-2">
        {/* Status & Meta */}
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
            dot={false}
          >
            {evidence.status.replace('_', ' ')}
          </Badge>
          <Badge variant="blueprint" size="sm">
            {evidence.type.replace('_', ' ')}
          </Badge>
          <span className="text-xs text-muted num sm:ml-auto">
            Committed {evidence.uploadedAt}
          </span>
        </div>

        {/* Forensic Summary */}
        <div className="pt-3 border-t border-rule space-y-1.5">
          <span className="text-xs font-bold text-muted block">
            Artifact forensic analysis summary
          </span>
          <p className="text-sm text-ink leading-relaxed bg-paper p-3.5 border-l-2 border-accent">
            {evidence.summary}
          </p>
        </div>

        {/* Verification & Payload Stats */}
        <div className="pt-3 border-t border-rule grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <span className="text-xs font-bold text-muted block">
              Empirical confidence
            </span>
            <div className="flex items-baseline gap-2 num">
              <span
                className={`text-2xl font-black ${
                  evidence.confidenceScore >= 90
                    ? 'text-accent-2'
                    : evidence.confidenceScore >= 70
                    ? 'text-accent'
                    : 'text-crt-r'
                }`}
              >
                {evidence.confidenceScore}%
              </span>
              <span className="text-muted text-xs font-bold">corroborated</span>
            </div>
          </div>

          <div className="space-y-1 pl-4 border-l border-rule">
            <span className="text-xs font-bold text-muted block">
              Specimen size
            </span>
            <div className="text-2xl font-black text-ink num">{evidence.fileSize}</div>
          </div>
        </div>

        {/* Cryptographic SHA-256 Checksum */}
        <div className="p-3 rounded-none bg-paper border-2 border-rule flex items-center gap-2.5 text-xs text-ink-2">
          <Hash className="h-4 w-4 text-accent-2 shrink-0" aria-hidden="true" />
          <span className="font-mono truncate">
            SHA-256: 8f4a21e7b99c836d50f3b432a2e46820c749e491fa122…
          </span>
        </div>

        {/* Linked Decisions */}
        <div className="pt-3 border-t border-rule space-y-2">
          <span className="text-xs font-bold text-muted block">
            Causal decision citations
          </span>
          <div className="flex flex-wrap gap-2">
            {evidence.linkedDecisionIds.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none bg-paper border border-accent text-accent font-mono text-xs font-bold"
              >
                <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{id}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};
