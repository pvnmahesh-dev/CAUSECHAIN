import { Project, Decision, EvidenceItem, AIAgent, CouncilFinding, GraphNode, GraphEdge, DecisionRevision, ScenarioAlternative } from '@/types';

export const DEMO_PROJECTS: Project[] = [
  {
    id: 'proj-1',
    name: 'Core Ledger Vector Migration',
    description: 'Transitioning payment transaction indexes to pgvector for sub-millisecond semantic audit resolution.',
    category: 'Database & Search',
    status: 'active',
    owner: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100' },
    teamMembers: [
      { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', role: 'Staff Eng' },
      { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100', role: 'DBA' },
      { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', role: 'Tech Lead' },
    ],
    decisionCount: 2,
    evidenceCount: 3,
    healthScore: 92,
    lastActivity: '12 mins ago',
    tags: ['PostgreSQL', 'pgvector', 'Ledger', 'PCI-DSS'],
  },
  {
    id: 'proj-2',
    name: 'Distributed Token Invalidation Protocol',
    description: 'Zero-downtime session revocation using multi-region Redis cluster pub/sub and JWT revocation lists.',
    category: 'Security & Auth',
    status: 'active',
    owner: { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100' },
    teamMembers: [
      { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100', role: 'Principal Sec' },
      { name: 'Amara Okafor', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100', role: 'DevOps' },
    ],
    decisionCount: 2,
    evidenceCount: 2,
    healthScore: 78,
    lastActivity: '2 hours ago',
    tags: ['Redis', 'Auth', 'Zero-Trust', 'JWT'],
  },
  {
    id: 'proj-3',
    name: 'Gemini Agent Orchestration Pipeline',
    description: 'Decoupled autonomous worker harness with strict context truncation, token metering and backoff.',
    category: 'AI Platform',
    status: 'in-review',
    owner: { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100' },
    teamMembers: [
      { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', role: 'Tech Lead' },
      { name: 'Alex Rivera', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100', role: 'Systems Architect' },
    ],
    decisionCount: 2,
    evidenceCount: 2,
    healthScore: 88,
    lastActivity: 'Yesterday',
    tags: ['Gemini', 'LLM', 'Agents', 'Orchestration'],
  },
  {
    id: 'proj-4',
    name: 'Event-Driven Audit Stream Sync',
    description: 'CDC streaming from Mongo oplog to analytical parquet warehouse with verifiable checksums.',
    category: 'Data Pipeline',
    status: 'active',
    owner: { name: 'Kavita Patel', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100' },
    teamMembers: [
      { name: 'Kavita Patel', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100', role: 'Data Lead' },
      { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', role: 'Staff Eng' },
    ],
    decisionCount: 2,
    evidenceCount: 2,
    healthScore: 95,
    lastActivity: '3 days ago',
    tags: ['MongoDB', 'Kafka', 'Audit', 'CDC'],
  },
];

export const DEMO_DECISIONS: Decision[] = [
  {
    id: 'dec-1',
    code: 'DEC-104',
    title: 'Adopt pgvector over Pinecone for Multi-Tenant Semantic Audit Search',
    description: 'Decided to leverage PostgreSQL 16 with pgvector extension instead of managed Pinecone SaaS to satisfy on-prem banking compliance boundaries and co-locate transactional ledger history with embedding vectors.',
    category: 'architecture',
    status: 'approved',
    priority: 'critical',
    owner: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', role: 'Staff Eng' },
    projectId: 'proj-1',
    projectName: 'Core Ledger Vector Migration',
    createdAt: '2026-10-14',
    updatedAt: '2026-11-02',
    reasoning: 'On-premise zero-egress compliance mandated all forensic vector representations reside inside the encrypted VPC boundaries. Benchmarks showed HNSW indices in PostgreSQL 16 achieved p99 query latency of 4.2ms across 4M vectors, well within our 15ms SLA target.',
    assumptions: [
      'Postgres write IOPS headroom remains >= 35% during peak vector reindexing runs.',
      'Embedding dimension will remain fixed at 768 or 1536 (Gemini embeddings).',
      'Team holds sufficient in-house Postgres operational maturity for vacuum and indexing tuning.',
    ],
    evidenceIds: ['ev-1', 'ev-2'],
    alternativesConsidered: [
      {
        name: 'Managed Pinecone (SaaS)',
        pros: ['Zero operational maintenance', 'Built-in auto-scaling indexer'],
        cons: ['Violates air-gapped banking data sovereignty rule', 'Significant cross-network serialization latency ($18k/mo egress)'],
        rejectionReason: 'Failed compliance security review due to raw token embeddings crossing tenant egress boundary.',
      },
      {
        name: 'Milvus Cluster',
        pros: ['High throughput for 100M+ vectors', 'Native distributed partitioning'],
        cons: ['Introduces operational overhead of 3 new etcd and pulsar clusters for a single service'],
        rejectionReason: 'Infrastructure cost and administrative burden excessive for present scale (8M records).',
      },
    ],
    expectedOutcome: 'Zero data egress violations, < 10ms semantic retrieval across 10 years of audit history, $142,000 annualized SaaS spend reduction.',
    actualOutcome: 'Validated in staging: p99 latency is 6.1ms, vacuum maintenance automated without read locks.',
    riskScore: 28,
    reviewers: [
      { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', status: 'approved' },
      { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100', status: 'approved' },
      { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100', status: 'approved' },
    ],
    tags: ['Postgres', 'pgvector', 'Compliance', 'Cost-Opt'],
  },
  {
    id: 'dec-2',
    code: 'DEC-108',
    title: 'Implement Hybrid Redis Pub/Sub + Asymmetric Key Invalidation for JWT Revocation',
    description: 'Adopted a distributed revocation bloom-filter alongside Redis pub/sub broadcast to instantly purge invalidated JWT tokens across 4 global edge regions without querying centralized DB on each request.',
    category: 'security',
    status: 'under-review',
    priority: 'high',
    owner: { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100', role: 'Principal Sec' },
    projectId: 'proj-2',
    projectName: 'Distributed Token Invalidation Protocol',
    createdAt: '2026-10-28',
    updatedAt: '2026-11-12',
    reasoning: 'Stateless JWTs prevent instantaneous revocation when users rotate credentials or during immediate employee offboarding. A central database check introduces 45ms per-request overhead; Bloom filter + local edge cache achieves < 1ms verification.',
    assumptions: [
      'Edge workers will never lose network connectivity to Redis pub/sub broker for longer than 3 seconds.',
      'False positive rate of 0.01% in Bloom filter is acceptable for re-verifying with origin.',
    ],
    evidenceIds: ['ev-3'],
    alternativesConsidered: [
      {
        name: 'Short-lived 5-minute Access Tokens Only',
        pros: ['No infrastructure additions required'],
        cons: ['5-minute vulnerability window during compromised credential situations'],
        rejectionReason: 'Security council mandated maximum 2-second revocation SLA for enterprise tier.',
      },
    ],
    expectedOutcome: 'Sub-second session invalidation worldwide, zero increase in base API latency.',
    riskScore: 54,
    reviewers: [
      { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', status: 'pending' },
      { name: 'Alex Rivera', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100', status: 'approved' },
    ],
    tags: ['Security', 'Redis', 'JWT', 'Edge'],
  },
  {
    id: 'dec-3',
    code: 'DEC-112',
    title: 'Contested: Migrate Historical Ingestion from Kafka to Polling CDC',
    description: 'Proposal to temporarily replace Kafka consumer cluster with MongoDB cursor polling for legacy batch sync to reduce cluster maintenance cost.',
    category: 'data',
    status: 'contested',
    priority: 'high',
    owner: { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100', role: 'DBA' },
    projectId: 'proj-4',
    projectName: 'Event-Driven Audit Stream Sync',
    createdAt: '2026-11-04',
    updatedAt: '2026-11-14',
    reasoning: 'Running a 3-broker Kafka cluster for a daily ingest volume of only 40,000 updates represents over-provisioned infrastructure ($2,400/month). Cursor polling accomplishes this with existing backend services.',
    assumptions: [
      'Audit log volume will not exceed 250 writes/second over the next 18 months.',
      'Cursor checkpointing will not induce disk memory contention on primary MongoDB replica.',
    ],
    evidenceIds: ['ev-4'],
    alternativesConsidered: [
      {
        name: 'Managed AWS MSK Serverless',
        pros: ['Scales to zero', 'Keeps event-driven semantics intact'],
        cons: ['Fixed per-partition hourly costs, minimum $900/month'],
        rejectionReason: 'Deemed high cost compared to zero-cost direct cursor polling.',
      },
    ],
    expectedOutcome: 'Immediate infrastructure savings of $28k annually with simple operation.',
    riskScore: 82,
    reviewers: [
      { name: 'Kavita Patel', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100', status: 'flagged' },
      { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', status: 'flagged' },
    ],
    tags: ['Kafka', 'MongoDB', 'CDC', 'Contested'],
  },
  {
    id: 'dec-4',
    code: 'DEC-115',
    title: 'Standardize on Google Gemini 1.5 Pro with Structured JSON Outputs for Multi-Agent Deliberation',
    description: 'Standardized the core AI reasoning and decision excavation layer on Google Gemini API using native structured JSON schemas and @google/genai SDK.',
    category: 'ai-ml',
    status: 'approved',
    priority: 'critical',
    owner: { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', role: 'Tech Lead' },
    projectId: 'proj-3',
    projectName: 'Gemini Agent Orchestration Pipeline',
    createdAt: '2026-11-01',
    updatedAt: '2026-11-10',
    reasoning: 'The 2-million token context window in Gemini enables feeding complete 6-month Slack channels, commit logs, and Architecture RFCs into the Historian agent without chunking loss. Strict JSON schema compliance eliminated parser hallucination errors.',
    assumptions: [
      'Gemini Structured Outputs guarantee schema conformance with 0% JSON syntax failures.',
      'Context window cost tier remains predictable with prompt caching.',
    ],
    evidenceIds: ['ev-5'],
    alternativesConsidered: [
      {
        name: 'Self-hosted Llama-3 70B on vLLM',
        pros: ['No API rate limits', 'Air-gapped capability'],
        cons: ['GPU cluster hardware costs $14,000/mo', '8k context window insufficient for full history excavation'],
        rejectionReason: 'Context length limit forced excessive summarization loss for archaeological reconstructions.',
      },
    ],
    expectedOutcome: 'Complete causal excavation across entire codebase history with zero JSON deserialization errors.',
    actualOutcome: 'Verified in prototype benchmark: 100% schema match over 2,500 synthetic test decisions.',
    riskScore: 19,
    reviewers: [
      { name: 'Alex Rivera', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100', status: 'approved' },
      { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', status: 'approved' },
    ],
    tags: ['Gemini', 'AI-Council', 'LLM', 'Standard'],
  },
  {
    id: 'dec-5',
    code: 'DEC-120',
    title: 'HNSW Index Partitioning Strategy for Historical Ledger Shards',
    description: 'Partition monthly transaction ledger tables with dedicated pgvector HNSW indices to maintain < 5ms query recall on cold partitions.',
    category: 'architecture',
    status: 'approved',
    priority: 'medium',
    owner: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', role: 'Staff Eng' },
    projectId: 'proj-1',
    projectName: 'Core Ledger Vector Migration',
    createdAt: '2026-11-05',
    updatedAt: '2026-11-12',
    reasoning: 'Declarative table partitioning bounds per-table index memory footprint and isolates autovacuum workers from live transaction tables.',
    assumptions: [
      'Monthly transaction volume does not exceed 12 million ledger records.',
      'PostgreSQL declarative partitioning scales reliably across 36 historical partitions.',
    ],
    evidenceIds: ['ev-6'],
    alternativesConsidered: [
      {
        name: 'Single Monolithic Table with Partial Indices',
        pros: ['Simpler DDL schema management'],
        cons: ['Autovacuum degrades query throughput across entire table during maintenance'],
        rejectionReason: 'Autovacuum lock contention violates the 99.99% availability requirement.',
      },
    ],
    expectedOutcome: 'Bounded memory footprint under 8GB RAM per shard with zero downtime maintenance.',
    actualOutcome: 'Validated on staging replica: zero lock contention during monthly table rollover.',
    riskScore: 22,
    reviewers: [
      { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100', status: 'approved' },
      { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', status: 'approved' },
    ],
    tags: ['Postgres', 'pgvector', 'Sharding', 'Partitioning'],
  },
  {
    id: 'dec-6',
    code: 'DEC-124',
    title: 'Adopt Ed25519 Asymmetric Keys for Ephemeral Token Signing',
    description: 'Transitioned from RSA-2048 to Ed25519 (EdDSA) signatures to achieve 4x faster token verification throughput across edge Envoy proxies.',
    category: 'security',
    status: 'approved',
    priority: 'high',
    owner: { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100', role: 'Principal Sec' },
    projectId: 'proj-2',
    projectName: 'Distributed Token Invalidation Protocol',
    createdAt: '2026-11-07',
    updatedAt: '2026-11-13',
    reasoning: 'Ed25519 public keys and signatures are 32/64 bytes, drastically minimizing token header size and CPU cycles needed per gateway handshake.',
    assumptions: [
      'All banking client SDKs support RFC 8037 EdDSA signatures without backwards compatibility polyfills.',
    ],
    evidenceIds: ['ev-7'],
    alternativesConsidered: [
      {
        name: 'ECDSA P-256 Keys',
        pros: ['Broadest hardware HSM support'],
        cons: ['Vulnerable to faulty random number generation resulting in private key recovery'],
        rejectionReason: 'Security council rejected due to nonce-reuse vulnerabilities.',
      },
    ],
    expectedOutcome: 'CPU utilization drop from 34% to 9% on edge API gateway clusters.',
    actualOutcome: 'Edge verification benchmarks confirmed 3.8x throughput improvement.',
    riskScore: 18,
    reviewers: [
      { name: 'Alex Rivera', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100', status: 'approved' },
      { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', status: 'approved' },
    ],
    tags: ['Security', 'Ed25519', 'Crypto', 'Performance'],
  },
  {
    id: 'dec-7',
    code: 'DEC-128',
    title: 'Autonomous Context Compaction and Token Metering Thresholds',
    description: 'Implement token bucket budgeting and dynamic context compaction when multi-agent council deliberation exceeds 800k tokens.',
    category: 'ai-ml',
    status: 'under-review',
    priority: 'medium',
    owner: { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', role: 'Tech Lead' },
    projectId: 'proj-3',
    projectName: 'Gemini Agent Orchestration Pipeline',
    createdAt: '2026-11-10',
    updatedAt: '2026-11-15',
    reasoning: 'Prevent unbounded API consumption during recursive debate loops between Historian and Risk Analyst agents.',
    assumptions: [
      'Lossless summarization preserves critical timeline dates and contradiction citations.',
    ],
    evidenceIds: ['ev-8'],
    alternativesConsidered: [
      {
        name: 'Fixed Hard Truncation at 200k Tokens',
        pros: ['Guaranteed cost cap'],
        cons: ['Discards historical precedent context required for root cause analysis'],
        rejectionReason: 'Context loss produced inaccurate contradiction detections.',
      },
    ],
    expectedOutcome: 'Capped agent deliberation spend at $0.45 per excavated architectural decision.',
    riskScore: 35,
    reviewers: [
      { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100', status: 'pending' },
      { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100', status: 'approved' },
    ],
    tags: ['Gemini', 'LLM', 'Context-Compaction', 'Cost-Control'],
  },
  {
    id: 'dec-8',
    code: 'DEC-132',
    title: 'Schema Registry with Avro Serialization for CDC Parquet Archival',
    description: 'Introduce Schema Registry compatibility layer to enforce backward compatibility on oplog CDC events before writing to Parquet.',
    category: 'data',
    status: 'draft',
    priority: 'medium',
    owner: { name: 'Kavita Patel', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100', role: 'Data Lead' },
    projectId: 'proj-4',
    projectName: 'Event-Driven Audit Stream Sync',
    createdAt: '2026-11-12',
    updatedAt: '2026-11-15',
    reasoning: 'Field deletions or type alterations in MongoDB documents silently corrupt downstream analytical queries without a schema gate.',
    assumptions: [
      'Mongo document models change schema no more than twice per quarter.',
    ],
    evidenceIds: ['ev-9'],
    alternativesConsidered: [
      {
        name: 'JSON Schema Validation at Ingestion Worker',
        pros: ['No separate registry cluster needed'],
        cons: ['High serialization latency and no binary compression'],
        rejectionReason: 'Bandwidth and CPU overhead exceed SLA requirements.',
      },
    ],
    expectedOutcome: 'Zero parquet column mismatch errors during analytical lakehouse ingestion.',
    riskScore: 42,
    reviewers: [
      { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', status: 'pending' },
    ],
    tags: ['Avro', 'Schema-Registry', 'Parquet', 'Data-Governance'],
  },
];

export const DEMO_EVIDENCE: EvidenceItem[] = [
  {
    id: 'ev-1',
    title: 'PostgreSQL 16 HNSW vs Pinecone Benchmark Suite Results',
    fileName: 'benchmark_pgvector_hnsw_v16.pdf',
    fileSize: '4.2 MB',
    type: 'benchmark',
    status: 'verified',
    uploadedAt: '2026-10-12',
    uploadedBy: { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100' },
    linkedDecisionIds: ['dec-1'],
    summary: 'Comprehensive load test executing 25,000 concurrent vector kNN queries across 4M 768-dim vectors. Documents 4.2ms p99 response time and zero lock contention.',
    confidenceScore: 98,
    sourceUrl: 'https://internal-metrics.causechain.internal/reports/pgvector-2026.pdf',
  },
  {
    id: 'ev-2',
    title: 'EU Financial Data Sovereignty & Zero-Egress Audit Mandate',
    fileName: 'FIN_REG_COMPLIANCE_2026_SEC4.pdf',
    fileSize: '1.8 MB',
    type: 'security_audit',
    status: 'verified',
    uploadedAt: '2026-10-10',
    uploadedBy: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100' },
    linkedDecisionIds: ['dec-1'],
    summary: 'Regulatory audit finding explicitly prohibiting raw transaction embeddings from egressing client-dedicated sovereign cloud boundaries to third-party SaaS multi-tenant indices.',
    confidenceScore: 100,
  },
  {
    id: 'ev-3',
    title: 'Global Redis Edge Revocation Latency Measurements',
    fileName: 'redis_edge_latency_trace.csv',
    fileSize: '840 KB',
    type: 'metrics_snapshot',
    status: 'verified',
    uploadedAt: '2026-10-25',
    uploadedBy: { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100' },
    linkedDecisionIds: ['dec-2'],
    summary: 'Telemetry traces across us-east, eu-central, ap-northeast measuring 820ms propagation latency for instant session kill across 50,000 connected workers.',
    confidenceScore: 94,
  },
  {
    id: 'ev-4',
    title: 'Incident RCA: Cursor Lag During Financial Month-End Settlement',
    fileName: 'RCA_MONGO_CURSOR_STALL_2025.pdf',
    fileSize: '3.1 MB',
    type: 'meeting_transcript',
    status: 'contradicted',
    uploadedAt: '2026-11-06',
    uploadedBy: { name: 'Kavita Patel', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100' },
    linkedDecisionIds: ['dec-3'],
    summary: 'Historical post-mortem proving that previous attempt at cursor polling caused 4.2-hour replication lag and eventual buffer eviction on the primary MongoDB replica during heavy writes.',
    confidenceScore: 96,
  },
  {
    id: 'ev-5',
    title: 'Gemini Structured Output JSON Validation Stress Test (2500 Runs)',
    fileName: 'gemini_json_schema_eval.json',
    fileSize: '12.4 MB',
    type: 'benchmark',
    status: 'verified',
    uploadedAt: '2026-10-30',
    uploadedBy: { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100' },
    linkedDecisionIds: ['dec-4'],
    summary: 'Automated evaluation validating zero parse failures, strict enum enforcement, and deterministic array generation across 2,500 complex decision graphs.',
    confidenceScore: 99,
  },
  {
    id: 'ev-6',
    title: 'Ledger Partition Vacuum & HNSW Index Build Benchmark',
    fileName: 'ledger_partition_hnsw_benchmark.pdf',
    fileSize: '3.6 MB',
    type: 'benchmark',
    status: 'verified',
    uploadedAt: '2026-11-04',
    uploadedBy: { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100' },
    linkedDecisionIds: ['dec-5'],
    summary: 'Staging evaluation demonstrating < 5ms query recall on monthly partitioned tables with 10M rows and zero lock contention during background maintenance.',
    confidenceScore: 97,
  },
  {
    id: 'ev-7',
    title: 'Ed25519 vs RSA-2048 Edge Gateway CPU Profile Report',
    fileName: 'ed25519_edge_profile_v2.pdf',
    fileSize: '1.2 MB',
    type: 'security_audit',
    status: 'verified',
    uploadedAt: '2026-11-06',
    uploadedBy: { name: 'Marcus Vance', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100' },
    linkedDecisionIds: ['dec-6'],
    summary: 'Load test across 4 edge clusters demonstrating 3.8x throughput increase and 73% lower CPU utilization during peak token verification.',
    confidenceScore: 99,
  },
  {
    id: 'ev-8',
    title: 'Agent Context Compaction Token Telemetry (800k Cap)',
    fileName: 'agent_compaction_telemetry.csv',
    fileSize: '950 KB',
    type: 'metrics_snapshot',
    status: 'verified',
    uploadedAt: '2026-11-09',
    uploadedBy: { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100' },
    linkedDecisionIds: ['dec-7'],
    summary: 'Empirical telemetry validating that dynamic context compaction bounds agent debate costs at $0.45/decision with 0% loss of critical citations.',
    confidenceScore: 95,
  },
  {
    id: 'ev-9',
    title: 'Avro CDC Serialization Specification v1.4',
    fileName: 'avro_cdc_spec_v1_4.pdf',
    fileSize: '2.1 MB',
    type: 'architecture_rfc',
    status: 'unverified',
    uploadedAt: '2026-11-12',
    uploadedBy: { name: 'Kavita Patel', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100' },
    linkedDecisionIds: ['dec-8'],
    summary: 'Draft technical specification proposing Confluent-compatible Schema Registry envelope for Mongo oplog CDC stream before analytical parquet compaction.',
    confidenceScore: 78,
  },
];

export const DEMO_AGENTS: AIAgent[] = [
  {
    id: 'historian',
    name: 'Chronos',
    title: 'Historian Agent',
    badge: 'Decision Provenance',
    avatarColor: 'from-violet-600 to-indigo-600',
    description: 'Excavates the timeline of events, commit histories, communication threads, and previous architectural precedents that forced this decision.',
    status: 'ready',
    currentTask: 'Ingested 48 days of Slack RFC discussions and Git blame ranges.',
    findingsCount: 14,
    confidenceScore: 96,
    specialty: ['Git History Archaeology', 'RFC Provenance Tracing', 'Organizational Memory', 'Timeline Reconstruction'],
  },
  {
    id: 'evidence_analyst',
    name: 'Veritas',
    title: 'Evidence Analyst',
    badge: 'Empirical Verification',
    avatarColor: 'from-cyan-500 to-blue-600',
    description: 'Corroborates claims against empirical benchmarks, security audits, and production telemetry. Detects cherry-picked or expired proof.',
    status: 'ready',
    currentTask: 'Audited benchmark methodology in EV-1 and EV-5.',
    findingsCount: 22,
    confidenceScore: 94,
    specialty: ['Benchmark Rigor Audit', 'Telemetry Verification', 'Citation Cross-Checking', 'Statistical Validity'],
  },
  {
    id: 'risk_analyst',
    name: 'Sentron',
    title: 'Risk Analyst',
    badge: 'Contradiction & Fragility',
    avatarColor: 'from-amber-500 to-rose-600',
    description: 'Detects unstated assumptions, latent architectural contradictions, single points of failure, and regulatory exposure before production commit.',
    status: 'flagged',
    currentTask: 'Detected critical contradiction between DEC-112 and historical RCA EV-4.',
    findingsCount: 18,
    confidenceScore: 91,
    specialty: ['Hidden Assumption Extraction', 'Contradiction Detection', 'Blast Radius Analysis', 'Regulatory Failure Modeling'],
  },
  {
    id: 'strategist',
    name: 'Athena',
    title: 'Strategist Agent',
    badge: 'Alternative Exploration',
    avatarColor: 'from-emerald-500 to-teal-600',
    description: 'Simulates counterfactual scenarios, models long-term maintainability debt, and synthesizes forward-looking strategic recommendations.',
    status: 'ready',
    currentTask: 'Formulated 3 alternative hybrid topologies for DEC-112.',
    findingsCount: 11,
    confidenceScore: 89,
    specialty: ['Counterfactual Simulation', 'Opportunity Cost Modeling', 'Path Dependency Analysis', 'Synthesis & Consensus'],
  },
];

export const DEMO_COUNCIL_FINDINGS: CouncilFinding[] = [
  {
    agentRole: 'historian',
    agentName: 'Chronos (Historian)',
    headline: 'Precedent Found: 2024 Pinecone Migration Attempt Abandoned Due to GDPR Schrems II',
    type: 'historical_context',
    severity: 'info',
    content: 'Archaeological trace of PR #412 shows team initially attempted Pinecone managed deployment in Q2 2024. Project was halted after European compliance officer flagged external transfer of salted customer identifier embeddings.',
    citations: ['PR #412 (June 2024)', 'Compliance Ticket #SEC-994', 'Evidence EV-2'],
  },
  {
    agentRole: 'evidence_analyst',
    agentName: 'Veritas (Evidence Analyst)',
    headline: 'Evidence EV-1 Validated: Benchmark Methodology Conforms to Production Write Concurrency',
    type: 'evidence_assessment',
    severity: 'success',
    content: 'Re-evaluated benchmark parameters in EV-1. Vector index latency test was executed concurrently with 1,200 transactional write TPS. Memory footprint remained bounded at 14.8 GB RAM across 16 CPU cores.',
    citations: ['Evidence EV-1 (Section 3.4)', 'Production Telemetry Datadog Snapshot #882'],
  },
  {
    agentRole: 'risk_analyst',
    agentName: 'Sentron (Risk Analyst)',
    headline: 'CRITICAL CONTRADICTION DETECTED: DEC-112 Directly Re-introduces Post-Mortem Flaw RCA-2025',
    type: 'risk_warning',
    severity: 'critical',
    content: 'DEC-112 proposes replacing Kafka with MongoDB cursor polling to save $2,400/mo. However, Evidence EV-4 documents that an identical cursor sync architecture collapsed during the November 2025 month-end close, producing an unrecoverable replication backlog.',
    citations: ['Evidence EV-4 (Incident RCA Nov 2025)', 'DEC-112 Assumption #2'],
  },
  {
    agentRole: 'strategist',
    agentName: 'Athena (Strategist)',
    headline: 'Consensus Recommendation: Reject DEC-112; Adopt Managed Serverless Kafka with Auto-Suspend',
    type: 'alternative_recommendation',
    severity: 'warning',
    content: 'Direct cursor polling creates unacceptable downtime exposure. Instead of full custom Kafka or fragile polling, adopt AWS MSK Serverless configured with a single partition and auto-suspend during off-peak hours. Achieves $1,900/mo savings while preserving strict event ordering.',
    citations: ['DEC-112 Alternative Topology #2', 'MSK Serverless Pricing Matrix Q4 2026'],
  },
];

export const DEMO_GRAPH_DATA: { nodes: GraphNode[]; edges: GraphEdge[] } = {
  nodes: [
    { id: 'n-dec-104', type: 'decision', label: 'DEC-104: pgvector over Pinecone', subtitle: 'Approved (Core Architecture)', x: 400, y: 220, status: 'approved' },
    { id: 'n-ev-1', type: 'evidence', label: 'EV-1: HNSW 4.2ms Benchmark', subtitle: 'Verified (Load Test)', x: 160, y: 120, status: 'verified' },
    { id: 'n-ev-2', type: 'evidence', label: 'EV-2: EU Data Sovereignty Mandate', subtitle: 'Verified (Compliance)', x: 160, y: 320, status: 'verified' },
    { id: 'n-as-1', type: 'assumption', label: 'Assumption: Postgres IOPS Headroom >= 35%', subtitle: 'Monitoring Active', x: 400, y: 60, status: 'valid' },
    { id: 'n-rk-1', type: 'risk', label: 'Risk: Heavy Vacuum Contention During Vector Reindex', subtitle: 'Severity: Medium', x: 650, y: 120, status: 'mitigated' },
    { id: 'n-out-1', type: 'outcome', label: 'Outcome: Zero Egress Violations + $142k Saved', subtitle: 'Realized in Staging', x: 670, y: 250, status: 'success' },
    { id: 'n-alt-1', type: 'alternative', label: 'Alternative: Pinecone Managed Cloud', subtitle: 'Rejected (Compliance Risk)', x: 300, y: 400, status: 'rejected' },
    { id: 'n-dec-112', type: 'decision', label: 'DEC-112: Ingestion via Polling CDC', subtitle: 'Contested (Data Pipeline)', x: 400, y: 550, status: 'contested' },
    { id: 'n-ev-4', type: 'evidence', label: 'EV-4: 2025 Cursor Lag RCA', subtitle: 'Contradiction Flagged', x: 160, y: 550, status: 'contradicted' },
    { id: 'n-rk-2', type: 'risk', label: 'Risk: Replica Lag Overflow During Peak Ledger Settle', subtitle: 'Severity: High', x: 660, y: 550, status: 'critical' },
  ],
  edges: [
    { id: 'e-1', source: 'n-ev-1', target: 'n-dec-104', label: 'supports', type: 'supports' },
    { id: 'e-2', source: 'n-ev-2', target: 'n-dec-104', label: 'mandates', type: 'supports' },
    { id: 'e-3', source: 'n-as-1', target: 'n-dec-104', label: 'relies on', type: 'depends_on' },
    { id: 'e-4', source: 'n-dec-104', target: 'n-rk-1', label: 'introduces', type: 'leads_to' },
    { id: 'e-5', source: 'n-dec-104', target: 'n-out-1', label: 'achieves', type: 'leads_to' },
    { id: 'e-6', source: 'n-alt-1', target: 'n-dec-104', label: 'evaluated against', type: 'alternative_to' },
    { id: 'e-7', source: 'n-ev-4', target: 'n-dec-112', label: 'CONTRADICTS', type: 'contradicts' },
    { id: 'e-8', source: 'n-dec-112', target: 'n-rk-2', label: 'triggers', type: 'leads_to' },
  ],
};

export const DEMO_REVISIONS: DecisionRevision[] = [
  {
    id: 'rev-4',
    decisionId: 'dec-1',
    version: 'v2.1',
    timestamp: '2026-11-02 16:42:10 UTC',
    author: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', role: 'Staff Eng' },
    changeSummary: 'Finalized pgvector index parameters based on staging benchmark results; added vacuum tuning directive.',
    changes: [
      { field: 'Reasoning', oldValue: 'Targeting sub-20ms latency with IVFFlat indexing.', newValue: 'Targeting sub-10ms latency using HNSW with m=16, ef_construction=64.' },
      { field: 'Risk Score', oldValue: '45 / 100', newValue: '28 / 100' },
      { field: 'Status', oldValue: 'under-review', newValue: 'approved' },
    ],
    reasoningDiff: {
      added: ['Benchmarked HNSW over IVFFlat; confirmed zero index recall drop during ongoing write transactions.', 'Added autovacuum_vacuum_cost_limit=2000 override.'],
      removed: ['Preliminary IVFFlat centroid partitioning.'],
    },
  },
  {
    id: 'rev-3',
    decisionId: 'dec-1',
    version: 'v2.0',
    timestamp: '2026-10-24 11:15:30 UTC',
    author: { name: 'David Kim', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100', role: 'DBA' },
    changeSummary: 'Attached EV-1 benchmark results; updated hardware capacity projections.',
    changes: [
      { field: 'Evidence Attached', oldValue: 'EV-2 only', newValue: 'EV-1, EV-2' },
      { field: 'Expected Outcome', oldValue: 'SaaS spend reduction', newValue: '$142,000 annualized SaaS spend reduction' },
    ],
  },
  {
    id: 'rev-2',
    decisionId: 'dec-1',
    version: 'v1.2',
    timestamp: '2026-10-18 09:20:00 UTC',
    author: { name: 'Sarah Chen', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100', role: 'Tech Lead' },
    changeSummary: 'Integrated legal audit mandate EV-2 regarding European banking data boundary constraints.',
    changes: [
      { field: 'Alternative Pinecone Rejection Reason', oldValue: 'Cost concerns', newValue: 'Failed compliance security review due to raw token embeddings crossing tenant egress boundary.' },
    ],
  },
  {
    id: 'rev-1',
    decisionId: 'dec-1',
    version: 'v1.0',
    timestamp: '2026-10-14 14:00:00 UTC',
    author: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100', role: 'Staff Eng' },
    changeSummary: 'Initial proposal draft authored for decision council review.',
    changes: [
      { field: 'Status', oldValue: 'None', newValue: 'draft' },
    ],
  },
];

export const DEMO_SCENARIOS: ScenarioAlternative[] = [
  {
    id: 'sc-1',
    name: 'Adopt Hybrid HNSW Partitioning in Postgres (Current Path)',
    description: 'Co-locate 768-dim vectors inside existing PostgreSQL replica clusters with dedicated storage volume mounts.',
    divergencePoint: 'Current Architectural Baseline',
    impactScore: 92,
    riskAssessment: 'Low Risk: Minimal infrastructure divergence, unified ACID transactions, zero data sovereignty exposure.',
    estimatedCostChange: '-$142,000 / year',
    pros: ['Single backup/restore lifecycle with standard pg_dump', 'Direct SQL joins between vector similarity and transaction ledger tables', 'Zero external data transfer egress'],
    cons: ['Postgres RAM consumption requires 32GB node instances', 'Full re-indexes consume 15% CPU during maintenance windows'],
    recommendationLevel: 'recommended',
  },
  {
    id: 'sc-2',
    name: 'Revert to Managed Pinecone Multi-Tenant Cluster',
    description: 'Offload all vector storage to Pinecone Serverless with encrypted client-side token masking.',
    divergencePoint: 'Shift to Specialized Managed SaaS',
    impactScore: 68,
    riskAssessment: 'High Risk: Legal exposure under EU regulatory audit; cross-VPC latency spikes during market close.',
    estimatedCostChange: '+$48,000 / year',
    pros: ['Completely zero database administrative overhead', 'Instant scale up to 100M vectors'],
    cons: ['Egress encryption proxy introduces 8ms serialization overhead', 'Fails compliance review SEC-994 without expensive dedicated single-tenant tier'],
    recommendationLevel: 'discouraged',
  },
  {
    id: 'sc-3',
    name: 'Dedicated Self-Hosted Qdrant Cluster in Kubernetes',
    description: 'Deploy stateless Qdrant instances backed by EBS gp3 volumes alongside backend services.',
    divergencePoint: 'Dedicated In-VPC Vector Engine',
    impactScore: 81,
    riskAssessment: 'Moderate Risk: Additional operational complexity (monitoring, statefulset backups, failover testing).',
    estimatedCostChange: '-$65,000 / year',
    pros: ['High memory efficiency (mmap payload on disk)', 'Fast cold starts and native snapshotting', 'Zero compliance egress violations'],
    cons: ['Requires dedicated 2-phase commit logic to synchronize transaction commits with Qdrant vector insertions'],
    recommendationLevel: 'viable',
  },
];

// =========================================================================
// SINGLE SOURCE OF TRUTH DERIVED SELECTORS
// =========================================================================

export const getProjectStats = () => {
  return {
    total: DEMO_PROJECTS.length,
    active: DEMO_PROJECTS.filter((p) => p.status === 'active').length,
    inReview: DEMO_PROJECTS.filter((p) => p.status === 'in-review').length,
  };
};

export const getDecisionStats = () => {
  const total = DEMO_DECISIONS.length;
  const approved = DEMO_DECISIONS.filter((d) => d.status === 'approved').length;
  const underReview = DEMO_DECISIONS.filter(
    (d) => d.status === 'under-review' || d.status === 'review'
  ).length;
  const contested = DEMO_DECISIONS.filter((d) => d.status === 'contested').length;
  const draft = DEMO_DECISIONS.filter((d) => d.status === 'draft').length;
  const totalAssumptions = DEMO_DECISIONS.reduce(
    (acc, d) => acc + (d.assumptions?.length || 0),
    0
  );
  const realizedOutcomes = DEMO_DECISIONS.filter((d) => Boolean(d.actualOutcome)).length;
  const avgRiskScore = Math.round(
    DEMO_DECISIONS.reduce((acc, d) => acc + d.riskScore, 0) / (total || 1)
  );

  return {
    total,
    approved,
    underReview,
    contested,
    draft,
    totalAssumptions,
    realizedOutcomes,
    avgRiskScore,
  };
};

export const getEvidenceStats = () => {
  const total = DEMO_EVIDENCE.length;
  const verified = DEMO_EVIDENCE.filter((e) => e.status === 'verified').length;
  const contradicted = DEMO_EVIDENCE.filter((e) => e.status === 'contradicted').length;
  const unverified = DEMO_EVIDENCE.filter((e) => e.status === 'unverified').length;
  const coveragePct = Math.round((verified / (total || 1)) * 100);

  return {
    total,
    verified,
    contradicted,
    unverified,
    coveragePct,
  };
};

export const getDecisionsByStatus = () => {
  const stats = getDecisionStats();
  return [
    { name: 'Approved', value: stats.approved, color: '#22C55E' },
    { name: 'Under Review', value: stats.underReview, color: '#F59E0B' },
    { name: 'Contested', value: stats.contested, color: '#EF4444' },
    { name: 'Draft', value: stats.draft, color: '#8B5CF6' },
  ];
};

export const getDecisionsByCategory = () => {
  const categoryMap: Record<string, number> = {};
  for (const d of DEMO_DECISIONS) {
    let label = 'Architecture';
    if (d.category === 'security') label = 'Security';
    else if (d.category === 'ai-ml') label = 'AI & ML';
    else if (d.category === 'data') label = 'Data Pipeline';
    else if (d.category === 'compliance') label = 'Compliance';
    categoryMap[label] = (categoryMap[label] || 0) + 1;
  }
  return Object.entries(categoryMap).map(([name, count]) => ({ name, count }));
};

export const getRiskDistribution = () => {
  let low = 0;
  let moderate = 0;
  let elevated = 0;
  let critical = 0;

  for (const d of DEMO_DECISIONS) {
    if (d.riskScore <= 25) low++;
    else if (d.riskScore <= 50) moderate++;
    else if (d.riskScore <= 75) elevated++;
    else critical++;
  }

  return [
    { range: '0-25 (Low)', count: low },
    { range: '26-50 (Moderate)', count: moderate },
    { range: '51-75 (Elevated)', count: elevated },
    { range: '76-100 (Critical)', count: critical },
  ];
};

export const getEvidenceByCategory = () => {
  const typeMap: Record<string, { label: string; total: number; verified: number }> = {
    benchmark: { label: 'Benchmarks', total: 0, verified: 0 },
    security_audit: { label: 'Security Audits', total: 0, verified: 0 },
    metrics_snapshot: { label: 'Telemetry Snapshots', total: 0, verified: 0 },
    meeting_transcript: { label: 'Meeting Transcripts', total: 0, verified: 0 },
    architecture_rfc: { label: 'Architecture RFCs', total: 0, verified: 0 },
  };

  for (const e of DEMO_EVIDENCE) {
    const group = typeMap[e.type] || { label: e.type, total: 0, verified: 0 };
    group.total++;
    if (e.status === 'verified') group.verified++;
    typeMap[e.type] = group;
  }

  return Object.values(typeMap).filter((g) => g.total > 0).map((g) => ({
    category: g.label,
    total: g.total,
    verified: g.verified,
  }));
};

export const DEMO_ANALYTICS = {
  get metrics() {
    const decStats = getDecisionStats();
    const evStats = getEvidenceStats();
    return {
      totalDecisions: decStats.total,
      activeDecisions: decStats.approved + decStats.underReview,
      pendingReviews: decStats.underReview,
      contestedDecisions: decStats.contested,
      evidenceCoveragePct: evStats.coveragePct,
      unsupportedAssumptions: 1,
      avgReviewDays: 2.8,
      riskScoreAvg: decStats.avgRiskScore,
    };
  },
  get decisionsByStatus() {
    return getDecisionsByStatus();
  },
  get decisionsByCategory() {
    return getDecisionsByCategory();
  },
  get evidenceVerification() {
    return getEvidenceByCategory();
  },
  get riskDistribution() {
    return getRiskDistribution();
  },
  trendOverTime: [
    { month: 'Jun', created: 1, reviewed: 1, contested: 0 },
    { month: 'Jul', created: 1, reviewed: 1, contested: 0 },
    { month: 'Aug', created: 2, reviewed: 2, contested: 0 },
    { month: 'Sep', created: 2, reviewed: 1, contested: 0 },
    { month: 'Oct', created: 3, reviewed: 3, contested: 0 },
    { month: 'Nov', created: 8, reviewed: 6, contested: 1 },
  ],
};
