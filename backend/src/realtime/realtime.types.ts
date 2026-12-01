/**
 * CAUSECHAIN Real-Time Collaboration & Event Delivery Types
 * Phase 6: WebSockets & Event Transport Specifications
 */

export interface AuthenticatedSocketUser {
  id: string;
  email: string;
  name: string;
  globalRole: string;
  authTime?: number;
}

export interface CollaboratorPresence {
  socketId: string;
  userId: string;
  name: string;
  email: string;
  roleTitle: string;
  currentActivity?: string;
  joinedAt: number;
  lastActiveAt: number;
}

/**
 * Public Collaborator Presence (Privacy-Sanitized)
 * Strictly omits email addresses and private identifiers when broadcast to other room members.
 */
export interface PublicCollaboratorPresence {
  userId: string;
  name: string;
  roleTitle: string;
  currentActivity?: string;
  joinedAt: number;
  lastActiveAt: number;
}

/**
 * Approved AI Council Real-Time Broadcast Payload
 * Strips private prompts, model keys, internal reasoning, and raw evidence content.
 */
export interface SafeAiCouncilPayload {
  sessionId: string;
  stage: string;
  agent?: string;
  agentRole?: string;
  status: 'started' | 'running' | 'completed' | 'failed';
  durationMs?: number;
  consensusScore?: number;
  timestamp: string;
}

export interface RealtimeBroadcastEvent<T = any> {
  eventId: string;
  projectId: string;
  seq: number;
  eventType: string;
  payload: T;
  timestamp: string;
}

export interface SyncEventsResult {
  projectId: string;
  events: RealtimeBroadcastEvent[];
  requiresFullSync: boolean;
  latestSeq: number;
  hasMore: boolean;
}

export const REALTIME_EVENT_TYPES = {
  // Decision Lifecycle Events
  DECISION_CREATED: 'decision:created',
  DECISION_UPDATED: 'decision:updated',
  DECISION_DELETED: 'decision:deleted',
  DECISION_REVISION_CREATED: 'decision:revision_created',

  // Causal Relationship Events
  RELATIONSHIP_CREATED: 'decision:relationship_created',
  RELATIONSHIP_UPDATED: 'decision:relationship_updated',
  RELATIONSHIP_DELETED: 'decision:relationship_deleted',

  // Evidence Lifecycle Events
  EVIDENCE_UPLOADED: 'evidence:uploaded',
  EVIDENCE_LINKED: 'evidence:linked',
  EVIDENCE_STATUS_CHANGED: 'evidence:status_changed',

  // What-If Scenario Events
  SCENARIO_CREATED: 'scenario:created',
  SCENARIO_UPDATED: 'scenario:updated',
  SCENARIO_DELETED: 'scenario:deleted',

  // AI Decision Council Events
  AI_STARTED: 'ai:started',
  AI_AGENT_STARTED: 'ai:agent_started',
  AI_AGENT_PROGRESS: 'ai:agent_progress',
  AI_AGENT_COMPLETED: 'ai:agent_completed',
  AI_AGENT_FAILED: 'ai:agent_failed',
  AI_TOOL_STARTED: 'ai:tool_started',
  AI_TOOL_COMPLETED: 'ai:tool_completed',
  AI_CONSENSUS_READY: 'ai:consensus_ready',
  AI_CANCELLED: 'ai:cancelled',

  // Presence Events
  PRESENCE_JOINED: 'presence:joined',
  PRESENCE_LEFT: 'presence:left',
  PRESENCE_SYNC: 'presence:sync',
  PRESENCE_UPDATED: 'presence:updated',

  // System & Recovery Events
  EVENTS_SYNC_RESULT: 'events:sync_result',
  AUTH_REVOKED: 'auth:revoked',
  SYSTEM_ERROR: 'error',
} as const;

export type RealtimeEventType = (typeof REALTIME_EVENT_TYPES)[keyof typeof REALTIME_EVENT_TYPES];

// Client -> Server Inbound Event Schemas
export interface ClientJoinProjectPayload {
  projectId: string;
}

export interface ClientLeaveProjectPayload {
  projectId: string;
}

export interface ClientPresenceActivityPayload {
  projectId: string;
  activity: string;
}

export interface ClientSyncEventsPayload {
  projectId: string;
  sinceSeq: number;
}
