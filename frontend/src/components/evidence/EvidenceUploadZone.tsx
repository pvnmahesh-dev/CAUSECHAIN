'use client';

import React, { useState, useRef } from 'react';
import { UploadCloud, Hash, CheckCircle, FileCheck } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { EvidenceItem } from '@/types';

interface EvidenceUploadZoneProps {
  onUploaded: (newItem: EvidenceItem) => void;
}

export const EvidenceUploadZone: React.FC<EvidenceUploadZoneProps> = ({ onUploaded }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
            title: `Forensic Specimen: ${fileName.replace(/\.[^/.]+$/, '')}`,
            fileName,
            fileSize: '3.1 MB',
            type: fileName.endsWith('.csv') ? 'metrics_snapshot' : 'benchmark',
            status: 'verified',
            uploadedAt: new Date().toISOString().split('T')[0],
            uploadedBy: {
              name: 'Alex Rivera',
              avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
            },
            linkedDecisionIds: ['dec-1'],
            summary: 'Empirical artifact committed to chain of custody. SHA-256 verified and indexed for multi-agent council cross-examination.',
            confidenceScore: 98,
          };

          onUploaded(newItem);
          return 100;
        }
        return prev + 25;
      });
    }, 180);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleSimulatedUpload(e.dataTransfer.files[0].name);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleSimulatedUpload(e.target.files[0].name);
    }
  };

  return (
    <div
      onClick={() => fileInputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-[4px] border-2 border-dashed p-5 text-center transition-colors font-mono cursor-pointer ${
        isDragging
          ? 'border-emerald-400 bg-emerald-950/20'
          : 'border-[#262F3E] bg-[#131720] hover:border-[#3E4C63] hover:bg-[#161B26]'
      }`}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
      />
      <div className="flex flex-col items-center justify-center space-y-2.5">
        <div className="h-10 w-10 rounded-[2px] bg-[#161B26] border border-[#262F3E] flex items-center justify-center text-emerald-400 shadow-sm">
          <UploadCloud className="h-5 w-5" />
        </div>

        <div>
          <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">
            Forensic Ingestion Bay // Deposit Evidence Artifact
          </h4>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-md mx-auto leading-relaxed">
            Drop empirical benchmarks, load test CSVs, architecture RFCs, or post-mortem incident logs to establish verifiable chain of custody.
          </p>
        </div>

        {uploading ? (
          <div className="w-full max-w-xs space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[10px] text-emerald-400">
              <span className="flex items-center gap-1">
                <Hash className="h-3 w-3 animate-spin" />
                Computing SHA-256 Checksum...
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-1 w-full rounded-[2px] bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[10px] text-slate-400">
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#11151D] border border-[#262F3E]">
              Supported: .JSON, .CSV, .MD, .PDF, .LOG
            </span>
            <span>&bull;</span>
            <span className="text-emerald-400 font-semibold">
              Client SHA-256 Pre-Hashed
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
