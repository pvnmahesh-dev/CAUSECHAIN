'use client';

import React, { useState, useRef } from 'react';
import { UploadCloud, Hash } from 'lucide-react';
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
            summary:
              'Empirical artifact committed to chain of custody. SHA-256 verified and indexed for multi-agent council cross-examination.',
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
    <div className="font-body">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Select evidence artifact file"
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`arcade-motion-card w-full rounded-card border-2 border-dashed p-5 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
          isDragging
            ? 'border-accent-2 bg-paper-3 -translate-y-[2px]'
            : 'border-rule bg-paper-2 hover:border-accent-2 hover:bg-paper-3'
        }`}
      >
        <div className="flex flex-col items-center justify-center space-y-2.5">
          <div className="flex items-center gap-2 text-accent-2">
            <UploadCloud className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-black text-ink tracking-[-0.02em]">
              Forensic ingestion bay: deposit evidence artifact
            </h2>
          </div>

          <p className="text-xs text-ink-2 max-w-lg mx-auto leading-relaxed">
            Drop empirical benchmarks, load test CSVs, architecture RFCs, or post-mortem incident logs to establish verifiable chain of custody.
          </p>

          {uploading ? (
            <div className="w-full max-w-xs space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs text-accent-2 font-bold num">
                <span className="inline-flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Computing SHA-256 checksum…</span>
                </span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full rounded-none bg-paper border border-rule overflow-hidden">
                <div
                  className="arcade-progress-bar h-full bg-accent-2"
                  style={{ transform: `scaleX(${progress / 100})` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
              <span className="px-2 py-0.5 rounded-none bg-paper border border-rule text-ink-2 font-bold">
                Supported: .json, .csv, .md, .pdf, .log
              </span>
              <span className="px-2 py-0.5 rounded-none bg-paper border border-accent-2 text-accent-2 font-bold">
                Client SHA-256 pre-hashed
              </span>
            </div>
          )}
        </div>
      </button>
    </div>
  );
};
