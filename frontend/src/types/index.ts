export type DecisionStatus = 'approved' | 'under-review' | 'review' | 'contested' | 'draft' | 'archived';
export type DecisionPriority = 'critical' | 'high' | 'medium' | 'low';
export type DecisionCategory = 'architecture' | 'infrastructure' | 'security' | 'data' | 'ai-ml' | 'compliance';

export interface Decision {
  id: string;
  code: string; // e.g. "DEC-104"
  title: string;
  description: string;
  category: DecisionCategory;
  status: DecisionStatus;
  priority: DecisionPriority;
  owner: {
    name: string;
    avatar: string;
    role: string;
  };
  projectId: string;
  projectName: string;
  createdAt: string;
  updatedAt: string;
  reasoning: string;
  assumptions: string[];
  evidenceIds: string[];
  alternativesConsidered: {
    name: string;
    pros: string[];
    cons: string[];
    rejectionReason: string;
  }[];
  expectedOutcome: string;
  actualOutcome?: string;
  riskScore: number; // 0 - 100
  reviewers: {
    name: string;
    avatar: string;
    status: 'approved' | 'pending' | 'flagged';
  }[];
  tags: string[];
}

export interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  status: 'active' | 'in-review' | 'archived';
  owner: {
    name: string;
    avatar: string;
  };
  teamMembers: {
    name: string;
    avatar: string;
    role: string;
  }[];
  decisionCount: number;
  evidenceCount: number;
  healthScore: number; // 0 - 100
  lastActivity: string;
  tags: string[];
}

export type EvidenceType = 'benchmark' | 'pr_diff' | 'architecture_rfc' | 'security_audit' | 'meeting_transcript' | 'metrics_snapshot';
export type EvidenceStatus = 'verified' | 'pending_analysis' | 'contradicted' | 'unverified';

export interface EvidenceItem {
  id: string;
  title: string;
  fileName: string;
  fileSize: string;
  type: EvidenceType;
  status: EvidenceStatus;
  uploadedAt: string;
  uploadedBy: {
    name: string;
    avatar: string;
  };
  linkedDecisionIds: string[];
  summary: string;
  confidenceScore: number; // 0 - 100
  sourceUrl?: string;
}

export type AgentRole = 'historian' | 'evidence_analyst' | 'risk_analyst' | 'strategist';

export interface AIAgent {
  id: AgentRole;
  name: string;
  title: string;
  badge: string;
  avatarColor: string;
  description: string;
  status: 'ready' | 'analyzing' | 'flagged' | 'idle';
  currentTask?: string;
  findingsCount: number;
  confidenceScore: number;
  specialty: string[];
}

export interface CouncilFinding {
  agentRole: AgentRole;
  agentName: string;
  headline: string;
  type: 'historical_context' | 'evidence_assessment' | 'risk_warning' | 'alternative_recommendation';
  severity?: 'info' | 'warning' | 'critical' | 'success';
  content: string;
  citations: string[];
}

export type NodeType = 'decision' | 'evidence' | 'assumption' | 'risk' | 'outcome' | 'alternative';

export interface GraphNode {
  id: string;
  type: NodeType;
  label: string;
  subtitle?: string;
  x: number;
  y: number;
  status?: string;
  metadata?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  type?: 'supports' | 'contradicts' | 'depends_on' | 'leads_to' | 'alternative_to';
}

export interface DecisionRevision {
  id: string;
  decisionId: string;
  version: string;
  timestamp: string;
  author: {
    name: string;
    avatar: string;
    role: string;
  };
  changeSummary: string;
  changes: {
    field: string;
    oldValue: string;
    newValue: string;
  }[];
  reasoningDiff?: {
    added: string[];
    removed: string[];
  };
}

export interface ScenarioAlternative {
  id: string;
  name: string;
  description: string;
  divergencePoint: string;
  impactScore: number;
  riskAssessment: string;
  estimatedCostChange: string;
  pros: string[];
  cons: string[];
  recommendationLevel: 'recommended' | 'viable' | 'discouraged';
}
