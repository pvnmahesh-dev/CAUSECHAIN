'use client';

import React, { useState } from 'react';
import {
  CheckCircle,
  AlertTriangle,
  Compass,
  Download,
  ThumbsUp,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';

export const ConsolidatedReport: React.FC = () => {
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleAction = (msg: string) => {
    setFeedback(`Action Recorded: ${msg}`);
    setTimeout(() => setFeedback(null), 4000);
  };

  return (
    <div className="rounded-2xl border border-[#273249] bg-[#11182A] p-6 shadow-xl shadow-black/50 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#273249] gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs px-2 py-0.5 rounded bg-violet-950 text-violet-300 border border-violet-800/50">
              SYNTHESIS REPORT #CR-2026-11
            </span>
            <Badge variant="warning" dot>
              Contradiction Detected
            </Badge>
          </div>
          <h3 className="text-lg font-bold text-slate-100 tracking-tight">
            Multi-Agent Archaeological Audit: DEC-104 & DEC-112
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Ingested 4 evidentiary artifacts, 3 architecture RFCs, and 12 years of historical post-mortems.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={<Download className="h-3.5 w-3.5" />}
          onClick={() => handleAction('Exported PDF report')}
        >
          Export Forensic Dossier
        </Button>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 font-mono text-xs">
          {feedback}
        </div>
      )}

      {/* Primary Key Findings Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[#0D1222] border border-emerald-900/50 space-y-2">
          <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
            <CheckCircle className="h-4 w-4" />
            <span>DEC-104 Endorsed (High Confidence: 96%)</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Co-locating HNSW vector indices inside PostgreSQL 16 is corroborated by Evidence EV-1 and compliance mandate EV-2. Benchmarks prove zero egress violations and robust 4.2ms read latency.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#0D1222] border border-rose-900/60 space-y-2">
          <div className="flex items-center gap-2 text-rose-400 font-bold text-xs">
            <AlertTriangle className="h-4 w-4" />
            <span>DEC-112 Contested (Critical Conflict Detected)</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Risk Analyst detected that replacing Kafka with cursor polling re-creates the root cause of Incident RCA EV-4 (Month-end replication lag collapse). High probability of data loss during spikes.
          </p>
        </div>
      </div>

      {/* Strategic Recommendation */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-violet-950/40 via-[#11182A] to-cyan-950/30 border border-violet-800/40 space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-cyan-400" />
          <h4 className="text-sm font-bold text-white tracking-tight">
            Council Consensus Action Plan (Strategist Synthesis)
          </h4>
        </div>
        <p className="text-xs text-slate-200 leading-relaxed">
          The Council recommends rejecting DEC-112 in its current formulation. Instead of raw polling, migrate to AWS MSK Serverless configured with auto-suspend. This achieves 78% of the projected cost savings ($1,900/mo) without destroying replayability or risking buffer overrun.
        </p>
      </div>

      {/* Human Review Controls */}
      <div className="p-4 rounded-xl bg-[#0D1222] border border-[#273249] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="text-slate-300">
          <span className="font-semibold text-white">Human Review Required: </span>
          Lead Architect approval necessary to commit Council consensus to repository.
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => handleAction('Requested Deep Dive with extended context')}
          >
            Request Deep Dive
          </Button>
          <Button
            variant="cyan"
            size="sm"
            icon={<ThumbsUp className="h-3.5 w-3.5" />}
            onClick={() => handleAction('Adopted Council Strategic Consensus')}
          >
            Endorse Council Plan
          </Button>
        </div>
      </div>
    </div>
  );
};
