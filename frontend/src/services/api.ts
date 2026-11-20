import { apiClient } from '@/lib/auth/apiClient';
import { getAccessToken } from '@/lib/auth/tokenManager';
import { defaultRefreshCoordinator } from '@/lib/auth/tokenRefreshCoordinator';
import {
  Decision,
  Project,
  GraphNode,
  GraphEdge,
  DecisionRevision,
  ScenarioAlternative,
  EvidenceItem,
} from '@/types';

export interface HealthResponse {
  status: 'ok' | 'error';
  service: string;
  timestamp: string;
  uptime: number;
  environment: string;
}

export interface ApiResponse<T> {
  status: string;
  statusCode: number;
  message?: string;
  data: T;
}

const getApiBaseUrl = (): string => {
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
};

export async function checkBackendHealth(): Promise<HealthResponse> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/health`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`HTTP Error ${response.status}: ${response.statusText}`);
  }

  const data: HealthResponse = await response.json();
  return data;
}

// ============================================================================
// PROJECTS
// ============================================================================

export async function fetchProjects(): Promise<Project[]> {
  const res = await apiClient.get<ApiResponse<{ projects: Project[] }>>('/api/projects');
  return res.data?.projects || [];
}

export async function createProject(data: {
  name: string;
  description?: string;
  category?: string;
}): Promise<Project> {
  const res = await apiClient.post<ApiResponse<{ project: Project }>>('/api/projects', data);
  if (!res.data?.project) {
    throw new Error(res.message || 'Failed to initialize workspace');
  }
  return res.data.project;
}

// ============================================================================
// DECISIONS API
// ============================================================================

export async function fetchDecisionsByProject(
  projectId: string,
  params: {
    page?: number;
    limit?: number;
    status?: string;
    category?: string;
    priority?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  } = {}
): Promise<{ decisions: Decision[]; total: number }> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.status && params.status !== 'all') query.set('status', params.status);
  if (params.category && params.category !== 'all') query.set('category', params.category);
  if (params.priority && params.priority !== 'all') query.set('priority', params.priority);
  if (params.search) query.set('search', params.search);
  if (params.sortBy) query.set('sortBy', params.sortBy);
  if (params.sortOrder) query.set('sortOrder', params.sortOrder);

  const qs = query.toString();
  const endpoint = `/api/projects/${projectId}/decisions${qs ? `?${qs}` : ''}`;
  const res = await apiClient.get<ApiResponse<{ decisions: any[]; pagination: { total: number } }>>(endpoint);

  // Map to frontend Decision structure if needed
  const decisions = (res.data?.decisions || []).map((d: any) => ({
    id: d.id,
    code: d.code,
    title: d.title,
    description: d.description,
    category: d.category?.toLowerCase() || 'architecture',
    status: d.status?.toLowerCase().replace('_', '-') || 'draft',
    priority: d.priority?.toLowerCase() || 'medium',
    owner: {
      name: d.author?.name || 'Architect',
      avatar: d.author?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
      role: d.author?.role || 'Staff Eng',
    },
    projectId: d.projectId,
    projectName: d.project?.name || 'Architectural Workspace',
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    reasoning: d.reasoning,
    assumptions: (d.assumptions || []).map((a: any) => a.statement || String(a)),
    evidenceIds: (d.evidenceRefs || []).map((e: any) => e.mongoEvidenceId || e.id),
    alternativesConsidered: d.alternatives || [],
    expectedOutcome: d.expectedOutcome,
    actualOutcome: d.actualOutcome,
    riskScore: d.riskScore ?? 0,
    reviewers: (d.reviewers || []).map((r: any) => ({
      name: r.user?.name || 'Reviewer',
      avatar: r.user?.avatarUrl || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100',
      status: r.status?.toLowerCase() || 'pending',
    })),
    tags: (d.tags || []).map((t: any) => t.tag?.name || t.name || String(t)),
  }));

  return {
    decisions,
    total: res.data?.pagination?.total ?? decisions.length,
  };
}

export async function fetchDecisionDossier(projectId: string, id: string): Promise<any> {
  const res = await apiClient.get<ApiResponse<{ decision: any }>>(`/api/projects/${projectId}/decisions/${id}`);
  return res.data?.decision;
}

export async function createDecision(projectId: string, data: any): Promise<any> {
  const res = await apiClient.post<ApiResponse<{ decision: any }>>(`/api/projects/${projectId}/decisions`, data);
  return res.data?.decision;
}

// ============================================================================
// CAUSAL GRAPH & RELATIONSHIPS
// ============================================================================

export async function fetchProjectGraph(projectId: string): Promise<{
  nodes: GraphNode[];
  edges: GraphEdge[];
  meta: { decisionCount: number; edgeCount: number };
}> {
  const res = await apiClient.get<
    ApiResponse<{
      nodes: GraphNode[];
      edges: GraphEdge[];
      meta: { decisionCount: number; edgeCount: number };
    }>
  >(`/api/projects/${projectId}/graph`);

  return (
    res.data || {
      nodes: [],
      edges: [],
      meta: { decisionCount: 0, edgeCount: 0 },
    }
  );
}

export async function fetchBlastRadius(projectId: string, decisionId: string, maxDepth = 10): Promise<any> {
  const res = await apiClient.get<ApiResponse<any>>(
    `/api/projects/${projectId}/decisions/${decisionId}/blast-radius?maxDepth=${maxDepth}`
  );
  return res.data;
}

export async function fetchLineage(projectId: string, decisionId: string, maxDepth = 10): Promise<any> {
  const res = await apiClient.get<ApiResponse<any>>(
    `/api/projects/${projectId}/decisions/${decisionId}/lineage?maxDepth=${maxDepth}`
  );
  return res.data;
}

export async function createRelationship(
  projectId: string,
  data: {
    sourceDecisionId: string;
    targetDecisionId: string;
    type?: string;
    rationale?: string;
    weight?: number;
  }
): Promise<any> {
  const res = await apiClient.post<ApiResponse<{ relationship: any }>>(
    `/api/projects/${projectId}/relationships`,
    data
  );
  return res.data?.relationship;
}

export async function deleteRelationship(projectId: string, relationshipId: string): Promise<void> {
  await apiClient.delete(`/api/projects/${projectId}/relationships/${relationshipId}`);
}

// ============================================================================
// TIME MACHINE & HISTORICAL REVISIONS
// ============================================================================

export async function fetchDecisionRevisions(
  projectId: string,
  decisionId: string
): Promise<DecisionRevision[]> {
  const res = await apiClient.get<ApiResponse<{ revisions: any[] }>>(
    `/api/projects/${projectId}/decisions/${decisionId}/revisions`
  );
  const revisions = res.data?.revisions || [];
  return revisions.map((r: any) => ({
    id: r.id,
    decisionId: r.decisionId,
    version: r.version,
    timestamp: r.createdAt,
    author: {
      name: r.author?.name || 'Architect',
      avatar: r.author?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
      role: r.author?.role || 'Author',
    },
    changeSummary: r.changeSummary,
    changes: [],
    reasoningDiff: r.reasoningDiff,
  }));
}

export async function fetchRevisionSnapshot(
  projectId: string,
  decisionId: string,
  version: string
): Promise<any> {
  const res = await apiClient.get<ApiResponse<{ revision: any }>>(
    `/api/projects/${projectId}/decisions/${decisionId}/revisions/${version}`
  );
  return res.data?.revision;
}

export async function compareRevisions(
  projectId: string,
  decisionId: string,
  from: string,
  to: string
): Promise<any> {
  const res = await apiClient.get<ApiResponse<any>>(
    `/api/projects/${projectId}/decisions/${decisionId}/revisions/compare?from=${encodeURIComponent(
      from
    )}&to=${encodeURIComponent(to)}`
  );
  return res.data;
}

// ============================================================================
// WHAT-IF SCENARIOS
// ============================================================================

export async function fetchDecisionScenarios(
  projectId: string,
  decisionId: string
): Promise<ScenarioAlternative[]> {
  const res = await apiClient.get<ApiResponse<{ scenarios: any[] }>>(
    `/api/projects/${projectId}/decisions/${decisionId}/scenarios`
  );
  return (res.data?.scenarios || []).map((s: any) => ({
    id: s.id,
    name: s.name,
    description: s.description,
    divergencePoint: s.divergencePoint,
    impactScore: s.impactScore,
    riskAssessment: s.riskAssessment,
    estimatedCostChange: s.estimatedCostChange,
    pros: s.pros || [],
    cons: s.cons || [],
    recommendationLevel: (s.recommendationLevel?.toLowerCase() || 'viable') as any,
  }));
}

export async function createScenario(
  projectId: string,
  decisionId: string,
  data: {
    name: string;
    description: string;
    divergencePoint: string;
    riskAssessment: string;
    estimatedCostChange: string;
    impactScore?: number;
    recommendationLevel?: string;
    pros?: string[];
    cons?: string[];
  }
): Promise<any> {
  const res = await apiClient.post<ApiResponse<{ scenario: any }>>(
    `/api/projects/${projectId}/decisions/${decisionId}/scenarios`,
    data
  );
  return res.data?.scenario;
}

export async function deleteScenario(projectId: string, scenarioId: string): Promise<void> {
  await apiClient.delete(`/api/projects/${projectId}/scenarios/${scenarioId}`);
}

// ============================================================================
// ANALYTICS & ADVANCED SEARCH
// ============================================================================

export async function fetchProjectAnalytics(projectId: string): Promise<any> {
  const res = await apiClient.get<ApiResponse<any>>(`/api/projects/${projectId}/analytics`);
  return res.data;
}

export async function fetchCausalImpact(projectId: string): Promise<any> {
  const res = await apiClient.get<ApiResponse<any>>(`/api/projects/${projectId}/analytics/causal-impact`);
  return res.data;
}

export async function fetchDecisionsGroupBy(
  projectId: string,
  field: 'category' | 'status' | 'priority'
): Promise<any[]> {
  const res = await apiClient.get<ApiResponse<{ field: string; groups: any[] }>>(
    `/api/projects/${projectId}/decisions/group-by?field=${field}`
  );
  return res.data?.groups || [];
}

export async function searchProject(
  projectId: string,
  query: string,
  type = 'all'
): Promise<any> {
  const res = await apiClient.get<ApiResponse<any>>(
    `/api/projects/${projectId}/search?q=${encodeURIComponent(query)}&type=${type}`
  );
  return res.data;
}

// ============================================================================
// AI COUNCIL API (PHASE 4: GEMINI DECISION COUNCIL)
// ============================================================================

export interface CouncilRunSummary {
  sessionId: string;
  decisionId: string;
  projectId: string;
  status: string;
  tokensConsumed: number;
  executionMs: number;
  agentsParticipated: string[];
  synthesisSummary: string;
  integrityHash: string;
  createdAt: string;
  report?: any;
}

export async function fetchAICouncilRuns(
  projectId: string,
  decisionId: string
): Promise<CouncilRunSummary[]> {
  const res = await apiClient.get<ApiResponse<CouncilRunSummary[]>>(
    `/api/projects/${projectId}/decisions/${decisionId}/ai-council/runs`
  );
  return res.data || [];
}

export async function fetchAICouncilRunDetails(
  projectId: string,
  sessionId: string
): Promise<any> {
  const res = await apiClient.get<ApiResponse<any>>(
    `/api/projects/${projectId}/ai-council/runs/${sessionId}`
  );
  return res.data;
}

// ============================================================================
// EVIDENCE VAULT API (PHASE 2 & PHASE 3 CUSTODY PROTOCOL)
// ============================================================================

export async function fetchProjectEvidence(
  projectId: string,
  params: {
    page?: number;
    limit?: number;
    type?: string;
    verificationStatus?: string;
    search?: string;
    decisionId?: string;
  } = {}
): Promise<{ evidence: EvidenceItem[]; total: number }> {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.type && params.type !== 'all') query.set('type', params.type);
  if (params.verificationStatus && params.verificationStatus !== 'all') {
    query.set('verificationStatus', params.verificationStatus);
  }
  if (params.search) query.set('search', params.search);
  if (params.decisionId) query.set('decisionId', params.decisionId);

  const qs = query.toString();
  const endpoint = `/api/projects/${projectId}/evidence${qs ? `?${qs}` : ''}`;
  const res = await apiClient.get<any>(endpoint);

  const rawDocs = res?.data || res?.documents || [];
  const evidence: EvidenceItem[] = rawDocs.map((doc: any) => ({
    id: doc.id || doc._id,
    title: doc.title,
    fileName: doc.fileName || doc.file_name || 'specimen.bin',
    fileSize: doc.fileSizeBytes
      ? `${(doc.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : '1.2 MB',
    type: doc.type || 'benchmark',
    status: (doc.verificationStatus || 'verified').toLowerCase(),
    uploadedAt: doc.createdAt ? String(doc.createdAt).split('T')[0] : '2026-11-01',
    uploadedBy: {
      name: 'Architectural Vault Officer',
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
    },
    linkedDecisionIds: doc.linkedDecisions || [],
    summary: doc.summary || 'Empirical evidence specimen verified under chain-of-custody cryptographic protocol.',
    confidenceScore: doc.confidenceScore ?? 95,
  }));

  return {
    evidence,
    total: res?.meta?.total ?? evidence.length,
  };
}

export async function uploadEvidenceArtifact(
  projectId: string,
  file: File,
  meta: {
    title: string;
    type: string;
    summary?: string;
    decisionId?: string;
    confidenceScore?: number;
  }
): Promise<any> {
  const baseUrl = getApiBaseUrl();
  let token: string | null = null;
  try {
    token = await defaultRefreshCoordinator.getValidAccessToken();
  } catch {
    token = getAccessToken();
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('projectId', projectId);
  formData.append('title', meta.title);
  formData.append('type', meta.type);
  if (meta.summary) formData.append('summary', meta.summary);
  if (meta.decisionId) formData.append('decisionId', meta.decisionId);
  if (meta.confidenceScore !== undefined) {
    formData.append('confidenceScore', String(meta.confidenceScore));
  }

  const res = await fetch(`${baseUrl}/api/projects/${projectId}/evidence/upload`, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: 'application/json',
    },
    body: formData,
  });

  if (!res.ok) {
    throw new Error(`Upload failed with status ${res.status}: ${res.statusText}`);
  }

  return res.json();
}

export async function deliberateAICouncilStream(
  projectId: string,
  decisionId: string,
  onEvent: (event: any) => void,
  options: { mock?: boolean } = {}
): Promise<() => void> {
  const baseUrl = getApiBaseUrl();
  let token: string | null = null;
  try {
    token = await defaultRefreshCoordinator.getValidAccessToken();
  } catch {
    token = getAccessToken();
  }

  const mockQuery = options.mock ? '&mock=true' : '';
  const url = `${baseUrl}/api/projects/${projectId}/decisions/${decisionId}/ai-council/deliberate?stream=true${mockQuery}`;

  const controller = new AbortController();

  fetch(url, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      Authorization: token ? `Bearer ${token}` : '',
      'Content-Type': 'application/json',
    },
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`SSE HTTP Error ${res.status}: ${res.statusText}`);
      }
      const reader = res.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const part of parts) {
          const lines = part.trim().split('\n');
          let eventType = 'message';
          let eventData = '';

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              eventType = line.slice(7).trim();
            } else if (line.startsWith('data: ')) {
              eventData = line.slice(6).trim();
            }
          }

          if (eventData) {
            try {
              const parsed = JSON.parse(eventData);
              onEvent({ type: eventType, data: parsed });
            } catch {
              onEvent({ type: eventType, data: eventData });
            }
          }
        }
      }
    })
    .catch((err) => {
      if (err.name !== 'AbortError') {
        onEvent({ type: 'error', data: { message: err.message } });
      }
    });

  return () => controller.abort();
}
