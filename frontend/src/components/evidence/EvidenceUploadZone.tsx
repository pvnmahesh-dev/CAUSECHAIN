'use client';

import React, { useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { EvidenceItem } from '@/types';

interface EvidenceUploadZoneProps {
  onUploaded: (newItem: EvidenceItem) => void;
}

export const EvidenceUploadZone: React.FC<EvidenceUploadZoneProps> = ({ onUploaded }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const handleSimulatedUpload = (fileName: string) => {
    setUploading(true);
    setProgress(20);

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setUploading(false);

          const newItem: EvidenceItem = {
            id: `ev-${Date.now()}`,
            title: `Forensic Trace: ${fileName.replace(/\.[^/.]+$/, '')}`,
            fileName,
            fileSize: '2.4 MB',
            type: fileName.endsWith('.csv') ? 'metrics_snapshot' : 'benchmark',
            status: 'verified',
            uploadedAt: new Date().toISOString().split('T')[0],
            uploadedBy: {
              name: 'Alex Rivera',
              avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
            },
            linkedDecisionIds: ['dec-1'],
            summary: 'Uploaded empirical proof artifact. Automatically parsed and indexed for multi-agent council cross-examination.',
            confidenceScore: 95,
          };

          onUploaded(newItem);
          return 100;
        }
        return prev + 25;
      });
    }, 200);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleSimulatedUpload(e.dataTransfer.files[0].name);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-200 ${
        isDragging
          ? 'border-cyan-400 bg-cyan-950/20'
          : 'border-[#273249] bg-[#11182A]/70 hover:border-slate-500 hover:bg-[#11182A]'
      }`}
    >
      <div className="flex flex-col items-center justify-center space-y-3">
        <div className="h-12 w-12 rounded-2xl bg-[#172036] border border-[#273249] flex items-center justify-center text-cyan-400 shadow-md">
          <UploadCloud className="h-6 w-6" />
        </div>

        <div>
          <h4 className="text-sm font-bold text-slate-100">
            Deposit Architectural Evidence Artifact
          </h4>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
            Drop benchmarks, post-mortem RCAs, telemetry traces, or compliance audits here to back
            decisions with verifiable proof.
          </p>
        </div>

        {uploading ? (
          <div className="w-full max-w-xs space-y-2 pt-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-cyan-400">
              <span>Ingesting & Verifying Checksum...</span>
              <span>{progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSimulatedUpload('benchmark_memory_alloc_2026.pdf')}
            >
              Upload Sample Benchmark PDF
            </Button>
            <Button
              variant="cyan"
              size="sm"
              onClick={() => handleSimulatedUpload('cluster_latency_telemetry.csv')}
            >
              Upload Telemetry CSV
            </Button>
          </div>
        )}

        <div className="text-[10px] font-mono text-slate-400 pt-1">
          Supported: PDF &bull; CSV &bull; JSON &bull; Markdown &bull; Up to 50MB per artifact
        </div>
        <div className="text-[10px] font-mono text-slate-500">
          Note: In-session demonstration upload. Real file parsing pipelines activate in Phase 3.
        </div>
      </div>
    </div>
  );
};
