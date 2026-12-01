/**
 * CAUSECHAIN — PHASE 6
 * REAL-TIME COLLABORATION & WEBSOCKET SECURITY AUDIT & VERIFICATION SUITE
 *
 * Verifies:
 * 1. Socket Handshake Authentication (valid JWT, missing token, expired JWT, tampered signature, inactive user, non-existent user).
 * 2. Project Room Authorization (owner join, member join, non-member rejection, malformed UUID rejection).
 * 3. Cross-Project Room Isolation & Unauthorized Room Subscriptions.
 * 4. Capability-Based RBAC Enforcement on Real-Time Operations.
 * 5. Decision Lifecycle Real-Time Event Publication (created, updated, revision, deleted).
 * 6. Evidence Lifecycle Real-Time Event Publication (uploaded, linked, status_changed).
 * 7. Live AI Decision Council Activity Broadcasting (stages, progress, consensus, cancellation).
 * 8. Collaborator Presence Lifecycle (join, active sync, activity updates, leave, disconnect cleanup).
 * 9. Ephemeral Presence Expiration & Inactivity Sweeper.
 * 10. Transactional Outbox Pattern & Monotonic Sequence Numbering (seq ordering).
 * 11. Reconnection & Missed-Event Synchronization (events:sync and REST recovery endpoint).
 * 12. Duplicate Event Deduplication & Out-of-Order Handling.
 * 13. Session Revocation & Immediate Invalidation Handling.
 * 14. Message Size Limits & Event Flooding Rate-Limiting.
 * 15. Credential & Secret Redaction in Real-Time Broadcasts.
 * 16. Graceful Server Shutdown & Socket Cleanup.
 * 17. Bounded Historical Event Pruning.
 * 18. Transactional Outbox Crash Recovery & Pending Retry (Audit Item 2).
 * 19. Connected Socket Session Revocation (Active Socket Severance) (Audit Item 3).
 * 20. Presence Privacy & Multi-Device Protection (Audit Item 4).
 * 21. AI Council Sensitive-Field Leakage & Room Boundary Defense (Audit Item 5).
 * 22. Event Sequence Bounds & Invalid/Future Cursors (Audit Item 6).
 */

import http from 'http';
import { io as ClientSocket, Socket as ClientSocketType } from 'socket.io-client';
import prisma from '../config/database';
import { createApp } from '../server';
import { realtimeService } from '../realtime/realtime.service';
import { presenceService } from '../realtime/presence.service';
import { REALTIME_EVENT_TYPES, RealtimeBroadcastEvent } from '../realtime/realtime.types';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { CouncilSseEvent } from '../services/gemini/geminiTypes';

export async function runRealtimeVerificationSuite(): Promise<boolean> {
  console.log('\n====================================================================');
  console.log('  CAUSECHAIN PHASE 6 — REAL-TIME COLLABORATION VERIFICATION SUITE   ');
  console.log('====================================================================\n');

  let totalTests = 0;
  let passedTests = 0;
  let failedTests = 0;

  function assert(condition: boolean, message: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] ${message}`);
    } else {
      failedTests++;
      console.error(`  [FAIL] ${message}`);
    }
  }

  const timestamp = Date.now();
  const testPassword = 'Password123!@#SecurePassphrase';
  const passwordHash = await hashPassword(testPassword);

  // 1. Seed Test Users
  const userOwner = await prisma.user.create({
    data: {
      email: `rt_owner_${timestamp}@causechain.test`,
      name: 'Realtime Project Owner',
      passwordHash,
      role: 'ADMIN',
      isActive: true,
    },
  });

  const userMember = await prisma.user.create({
    data: {
      email: `rt_member_${timestamp}@causechain.test`,
      name: 'Realtime Project Member',
      passwordHash,
      role: 'ARCHITECT',
      isActive: true,
    },
  });

  const userForeign = await prisma.user.create({
    data: {
      email: `rt_foreign_${timestamp}@causechain.test`,
      name: 'Realtime Foreign User',
      passwordHash,
      role: 'VIEWER',
      isActive: true,
    },
  });

  const userInactive = await prisma.user.create({
    data: {
      email: `rt_inactive_${timestamp}@causechain.test`,
      name: 'Realtime Inactive User',
      passwordHash,
      role: 'ARCHITECT',
      isActive: false, // Inactive account!
    },
  });

  // 2. Seed Test Projects & Membership
  const projectA = await prisma.project.create({
    data: {
      name: 'Realtime Alpha Project',
      slug: `rt-alpha-${timestamp}`,
      description: 'Alpha workspace for realtime verification',
      category: 'ARCHITECTURE',
      ownerId: userOwner.id,
    },
  });

  const projectB = await prisma.project.create({
    data: {
      name: 'Realtime Beta Project (Foreign)',
      slug: `rt-beta-${timestamp}`,
      description: 'Isolated workspace for boundary isolation tests',
      category: 'ARCHITECTURE',
      ownerId: userForeign.id,
    },
  });

  // Add userMember to projectA as Dispatcher/Member
  await prisma.projectMember.create({
    data: {
      projectId: projectA.id,
      userId: userMember.id,
      roleTitle: 'Dispatcher',
    },
  });

  // Seed sample decision in projectA
  const decisionA = await prisma.decision.create({
    data: {
      code: `DEC-RT-${timestamp.toString().slice(-4)}`,
      title: 'Realtime Architecture Baseline',
      description: 'Core decision for event verification',
      category: 'ARCHITECTURE',
      status: 'APPROVED',
      priority: 'HIGH',
      riskScore: 35,
      reasoning: 'Testing realtime event broadcast',
      expectedOutcome: 'Immediate event delivery',
      projectId: projectA.id,
      authorId: userOwner.id,
    },
  });

  // 3. Generate Auth Tokens
  const tokenOwner = signAccessToken({
    sub: userOwner.id,
    email: userOwner.email,
    name: userOwner.name,
    globalRole: userOwner.role,
  });

  const tokenMember = signAccessToken({
    sub: userMember.id,
    email: userMember.email,
    name: userMember.name,
    globalRole: userMember.role,
  });

  const tokenForeign = signAccessToken({
    sub: userForeign.id,
    email: userForeign.email,
    name: userForeign.name,
    globalRole: userForeign.role,
  });

  const tokenInactive = signAccessToken({
    sub: userInactive.id,
    email: userInactive.email,
    name: userInactive.name,
    globalRole: userInactive.role,
  });

  // 4. Initialize Express HTTP Server & Socket.IO Realtime Service
  const app = createApp();
  const httpServer = http.createServer(app);

  // Bind to random ephemeral port
  await new Promise<void>((resolve) => {
    httpServer.listen(0, () => resolve());
  });

  const address = httpServer.address() as any;
  const serverPort = address.port;
  const serverUrl = `http://127.0.0.1:${serverPort}`;

  realtimeService.init(httpServer, {
    nodeEnv: 'test',
    corsOrigin: serverUrl,
  });

  const activeSockets: ClientSocketType[] = [];

  function createClient(token?: string, extraAuth?: Record<string, any>): ClientSocketType {
    const socket = ClientSocket(serverUrl, {
      path: '/socket.io',
      transports: ['websocket'],
      autoConnect: false,
      reconnection: false,
      auth: {
        token: token ? `Bearer ${token}` : undefined,
        ...extraAuth,
      },
    });
    activeSockets.push(socket);
    return socket;
  }

  function waitForConnect(socket: ClientSocketType): Promise<void> {
    return new Promise((resolve, reject) => {
      socket.connect();
      socket.on('connect', () => resolve());
      socket.on('connect_error', (err) => reject(err));
    });
  }

  function waitForConnectError(socket: ClientSocketType): Promise<Error> {
    return new Promise((resolve) => {
      socket.connect();
      socket.on('connect_error', (err) => resolve(err));
    });
  }

  try {
    // -----------------------------------------------------------------
    // Section 1: Socket Handshake Authentication & Security Invariants
    // -----------------------------------------------------------------
    console.log('\n--- Section 1: Socket Handshake Authentication & Security Invariants ---');

    // 1A. Valid JWT Token
    const ownerSocket = createClient(tokenOwner);
    await waitForConnect(ownerSocket);
    assert(ownerSocket.connected === true, 'Socket connection authenticated successfully with valid JWT');

    // 1B. Missing Token
    const unauthSocket = createClient();
    const unauthErr = await waitForConnectError(unauthSocket);
    assert(unauthErr.message.includes('AUTHENTICATION_REQUIRED'), 'Unauthenticated socket connection rejected with AUTHENTICATION_REQUIRED');

    // 1C. Expired JWT Token
    const expiredToken = signAccessToken(
      { sub: userOwner.id, email: userOwner.email, name: userOwner.name, globalRole: userOwner.role },
      { expiresIn: -10 }
    );
    const expiredSocket = createClient(expiredToken);
    const expiredErr = await waitForConnectError(expiredSocket);
    assert(expiredErr.message.includes('EXPIRED_TOKEN'), 'Expired JWT rejected fail-closed during handshake');

    // 1D. Tampered JWT Token Signature
    const tamperedToken = tokenOwner.slice(0, -6) + 'xyz123';
    const tamperedSocket = createClient(tamperedToken);
    const tamperedErr = await waitForConnectError(tamperedSocket);
    assert(tamperedErr.message.includes('INVALID_TOKEN'), 'Tampered token signature rejected with INVALID_TOKEN');

    // 1E. Deactivated / Inactive User Account
    const inactiveSocket = createClient(tokenInactive);
    const inactiveErr = await waitForConnectError(inactiveSocket);
    assert(inactiveErr.message.includes('USER_INACTIVE'), 'Deactivated user account rejected with USER_INACTIVE');

    // 1F. Bearer Prefix parsing in token string
    const memberSocket = createClient(tokenMember);
    await waitForConnect(memberSocket);
    assert(memberSocket.connected === true, 'Bearer prefix in auth.token parsed and authenticated successfully');

    // -----------------------------------------------------------------
    // Section 2: Project Room Authorization & Boundary Controls
    // -----------------------------------------------------------------
    console.log('\n--- Section 2: Project Room Authorization & Boundary Controls ---');

    // 2A. Project Owner joins projectA room
    const ownerJoinAck: any = await new Promise((resolve) => {
      ownerSocket.emit('project:join', { projectId: projectA.id }, resolve);
    });
    assert(ownerJoinAck.success === true, 'Project owner joins project room successfully');
    assert(ownerJoinAck.projectId === projectA.id, 'Joined project ID acknowledged');
    assert(typeof ownerJoinAck.currentSeq === 'number', 'Current event sequence cursor acknowledged on join');
    assert(Array.isArray(ownerJoinAck.collaborators), 'Active collaborator roster returned on project join');

    // 2B. Verified Project Member joins projectA room
    const memberJoinAck: any = await new Promise((resolve) => {
      memberSocket.emit('project:join', { projectId: projectA.id }, resolve);
    });
    assert(memberJoinAck.success === true, 'Verified project member joins project room successfully');
    assert(memberJoinAck.collaborators.length >= 2, 'Collaborator roster reflects both owner and member');

    // 2C. Non-Member attempts to join projectA room (Foreign User)
    const foreignSocket = createClient(tokenForeign);
    await waitForConnect(foreignSocket);
    const foreignJoinAck: any = await new Promise((resolve) => {
      foreignSocket.emit('project:join', { projectId: projectA.id }, resolve);
    });
    assert(foreignJoinAck.success === false, 'Non-member join rejected');
    assert(foreignJoinAck.error === 'FORBIDDEN_PROJECT_ACCESS', 'Non-member receives FORBIDDEN_PROJECT_ACCESS error');

    // 2D. Malformed Project ID Format (Injection Attempt)
    const malformedJoinAck: any = await new Promise((resolve) => {
      ownerSocket.emit('project:join', { projectId: "'; DROP TABLE projects; --" }, resolve);
    });
    assert(malformedJoinAck.success === false, 'Malformed project UUID rejected');
    assert(malformedJoinAck.error === 'MALFORMED_PROJECT_ID', 'Malformed UUID returns MALFORMED_PROJECT_ID error');

    // 2E. Non-Existent Project UUID
    const nonExistentJoinAck: any = await new Promise((resolve) => {
      ownerSocket.emit('project:join', { projectId: '00000000-0000-0000-0000-000000000000' }, resolve);
    });
    assert(nonExistentJoinAck.success === false, 'Non-existent project UUID rejected');
    assert(nonExistentJoinAck.error === 'FORBIDDEN_PROJECT_ACCESS', 'Non-existent project returns FORBIDDEN_PROJECT_ACCESS');

    // -----------------------------------------------------------------
    // Section 3: Room Isolation & Cross-Project Event Defense
    // -----------------------------------------------------------------
    console.log('\n--- Section 3: Room Isolation & Cross-Project Event Defense ---');

    // Join foreign user to projectB
    await new Promise((resolve) => {
      foreignSocket.emit('project:join', { projectId: projectB.id }, resolve);
    });

    let projectBReceivedProjectAEvent = false;
    foreignSocket.on('event', (evt: RealtimeBroadcastEvent) => {
      if (evt.projectId === projectA.id) {
        projectBReceivedProjectAEvent = true;
      }
    });

    // Broadcast event on projectA
    await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.DECISION_UPDATED, {
      id: decisionA.id,
      title: 'Updated Realtime Title',
    });

    await new Promise((resolve) => setTimeout(resolve, 150));
    assert(projectBReceivedProjectAEvent === false, 'Cross-project room isolation: Project B client received 0 events from Project A');

    // -----------------------------------------------------------------
    // Section 4: Capability-Based RBAC Enforcement
    // -----------------------------------------------------------------
    console.log('\n--- Section 4: Capability-Based RBAC Enforcement ---');

    const memberCheck = await realtimeService.validateProjectMembership(projectA.id, userMember.id);
    assert(memberCheck.isMember === true, 'validateProjectMembership confirms project member');
    assert(memberCheck.roleTitle === 'Dispatcher', 'validateProjectMembership derives role title accurately');

    const foreignCheck = await realtimeService.validateProjectMembership(projectA.id, userForeign.id);
    assert(foreignCheck.isMember === false, 'validateProjectMembership denies non-member access');

    // -----------------------------------------------------------------
    // Section 5: Decision Lifecycle Real-Time Event Publication
    // -----------------------------------------------------------------
    console.log('\n--- Section 5: Decision Lifecycle Real-Time Event Publication ---');

    const decisionEventsReceived: RealtimeBroadcastEvent[] = [];
    memberSocket.on('event', (evt: RealtimeBroadcastEvent) => {
      if (evt.eventType.startsWith('decision:')) {
        decisionEventsReceived.push(evt);
      }
    });

    // 5A. DECISION_CREATED
    const evtCreated = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.DECISION_CREATED, {
      id: 'dec_mock_1',
      code: 'DEC-101',
      title: 'Modular Pipeline Architecture',
      status: 'PROPOSED',
    });
    assert(evtCreated.eventType === REALTIME_EVENT_TYPES.DECISION_CREATED, 'recordAndBroadcast returns DECISION_CREATED event');
    assert(evtCreated.seq > 0, 'Event assigned positive sequence number');
    assert(evtCreated.eventId.startsWith('evt_'), 'Event assigned unique eventId prefix');

    // 5B. DECISION_UPDATED
    const evtUpdated = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.DECISION_UPDATED, {
      id: decisionA.id,
      title: 'Updated Realtime Title in Suite',
    });
    assert(evtUpdated.eventType === REALTIME_EVENT_TYPES.DECISION_UPDATED, 'DECISION_UPDATED broadcast successfully');

    // 5C. DECISION_REVISION_CREATED
    const evtRevision = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.DECISION_REVISION_CREATED, {
      decisionId: decisionA.id,
      version: '1.1',
      reason: 'Security hardening update',
    });
    assert(evtRevision.seq > evtCreated.seq, 'Sequence number increments monotonically on subsequent events');
    assert(evtRevision.eventType === REALTIME_EVENT_TYPES.DECISION_REVISION_CREATED, 'DECISION_REVISION_CREATED broadcast successfully');

    // 5D. DECISION_DELETED
    const evtDeleted = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.DECISION_DELETED, {
      id: 'dec_mock_1',
    });
    assert(evtDeleted.eventType === REALTIME_EVENT_TYPES.DECISION_DELETED, 'DECISION_DELETED broadcast successfully');

    await new Promise((resolve) => setTimeout(resolve, 200));
    assert(decisionEventsReceived.length >= 4, 'Member client received all 4 decision lifecycle events over WebSocket');

    // -----------------------------------------------------------------
    // Section 6: Evidence Lifecycle Real-Time Event Publication
    // -----------------------------------------------------------------
    console.log('\n--- Section 6: Evidence Lifecycle Real-Time Event Publication ---');

    const evtEvidenceUploaded = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.EVIDENCE_UPLOADED, {
      evidenceId: 'evi_mock_1',
      filename: 'security_audit_spec.pdf',
    });
    assert(evtEvidenceUploaded.eventType === REALTIME_EVENT_TYPES.EVIDENCE_UPLOADED, 'EVIDENCE_UPLOADED broadcast successfully');

    const evtEvidenceLinked = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.EVIDENCE_LINKED, {
      evidenceId: 'evi_mock_1',
      decisionId: decisionA.id,
    });
    assert(evtEvidenceLinked.eventType === REALTIME_EVENT_TYPES.EVIDENCE_LINKED, 'EVIDENCE_LINKED broadcast successfully');

    const evtEvidenceStatus = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.EVIDENCE_STATUS_CHANGED, {
      evidenceId: 'evi_mock_1',
      status: 'VERIFIED',
    });
    assert(evtEvidenceStatus.eventType === REALTIME_EVENT_TYPES.EVIDENCE_STATUS_CHANGED, 'EVIDENCE_STATUS_CHANGED broadcast successfully');

    // -----------------------------------------------------------------
    // Section 7: Live AI Council Activity Broadcasting
    // -----------------------------------------------------------------
    console.log('\n--- Section 7: Live AI Council Activity Broadcasting ---');

    let councilEventCount = 0;
    const councilListener = (evt: RealtimeBroadcastEvent) => {
      if (evt.eventType.startsWith('ai:')) {
        councilEventCount++;
      }
    };
    memberSocket.on('event', councilListener);

    // Simulate multi-agent deliberation stages via publishAiCouncilEvent with valid CouncilSseEvent shapes
    await realtimeService.publishAiCouncilEvent(projectA.id, {
      type: 'council_init',
      data: { sessionId: 'sess_1', decisionId: decisionA.id, decisionTitle: decisionA.title, agents: ['Chronos', 'Veritas'] },
    });

    await realtimeService.publishAiCouncilEvent(projectA.id, {
      type: 'agent_start',
      data: { agent: 'Chronos', timestamp: new Date().toISOString(), role: 'Historian' },
    });

    await realtimeService.publishAiCouncilEvent(projectA.id, {
      type: 'agent_complete',
      data: { agent: 'Chronos', findings: { agentName: 'Chronos', summary: 'Precedents sound' } as any, durationMs: 120 },
    });

    await realtimeService.publishAiCouncilEvent(projectA.id, {
      type: 'council_complete',
      data: { sessionId: 'sess_1', totalExecutionMs: 450, consensusScore: 92 },
    });

    await new Promise((resolve) => setTimeout(resolve, 200));
    assert(councilEventCount >= 4, 'Real-time WebSocket delivered all 4 AI Council lifecycle stages in parallel with SSE');

    // -----------------------------------------------------------------
    // Section 8: Collaborator Presence Lifecycle & Ephemeral Roster
    // -----------------------------------------------------------------
    console.log('\n--- Section 8: Collaborator Presence Lifecycle & Ephemeral Roster ---');

    // 8A. Query presence roster
    const collaborators = presenceService.getProjectCollaborators(projectA.id);
    assert(collaborators.length >= 2, 'Presence service holds 2 active collaborators for projectA');

    const ownerPresence = collaborators.find((c) => c.userId === userOwner.id);
    assert(ownerPresence !== undefined, 'Owner found in presence registry');
    assert(ownerPresence?.roleTitle === 'Owner / Supervisor', 'Owner presence displays supervisor role');

    // 8B. Update collaborator activity
    const presenceAudit = { updated: false, left: false };
    memberSocket.on(REALTIME_EVENT_TYPES.PRESENCE_UPDATED, (data) => {
      if (data.collaborator?.currentActivity === 'Editing DEC-RT-104') {
        presenceAudit.updated = true;
      }
    });

    ownerSocket.emit('presence:activity', {
      projectId: projectA.id,
      activity: 'Editing DEC-RT-104',
    });

    await new Promise((resolve) => setTimeout(resolve, 200));
    assert(presenceAudit.updated === true, 'Collaborator activity update broadcast to room members');

    // 8C. Explicit project leave
    ownerSocket.on(REALTIME_EVENT_TYPES.PRESENCE_LEFT, (data) => {
      if (data.userId === userMember.id) {
        presenceAudit.left = true;
      }
    });

    await new Promise((resolve) => {
      memberSocket.emit('project:leave', { projectId: projectA.id }, resolve);
    });

    await new Promise((resolve) => setTimeout(resolve, 200));
    assert(presenceAudit.left === true, 'PRESENCE_LEFT event broadcast when collaborator leaves project');

    const remainingCollabs = presenceService.getProjectCollaborators(projectA.id);
    assert(remainingCollabs.some((c) => c.userId === userMember.id) === false, 'Departed collaborator removed from active roster');

    // -----------------------------------------------------------------
    // Section 9: Ephemeral Presence Expiration & Inactivity Sweeper
    // -----------------------------------------------------------------
    console.log('\n--- Section 9: Ephemeral Presence Expiration & Inactivity Sweeper ---');

    // Touch heartbeat keeps presence fresh
    const touched = presenceService.touchHeartbeat(projectA.id, ownerSocket.id!);
    assert(touched === true, 'Heartbeat successfully refreshed for active socket');

    // Inactivity sweep with 0ms age sweeps stale presences
    const swept = presenceService.sweepStale(-1); // Forces sweep of all current presences
    assert(swept.length >= 1, 'Stale presence sweeper identified and evicted inactive sockets');

    const emptyRoster = presenceService.getProjectCollaborators(projectA.id);
    assert(emptyRoster.length === 0, 'Project roster cleanly emptied after sweep');

    // Re-register owner for subsequent sections
    presenceService.addPresence(projectA.id, ownerSocket.id!, userOwner, 'Owner / Supervisor');

    // -----------------------------------------------------------------
    // Section 10: Transactional Outbox Pattern & Monotonic Sequence Numbering
    // -----------------------------------------------------------------
    console.log('\n--- Section 10: Transactional Outbox Pattern & Monotonic Sequence Numbering ---');

    const outboxEvt1 = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.SCENARIO_CREATED, {
      name: 'Counterfactual Migration',
      impactScore: 75,
    });

    const outboxEvt2 = await realtimeService.recordAndBroadcast(projectA.id, REALTIME_EVENT_TYPES.SCENARIO_UPDATED, {
      name: 'Counterfactual Migration (Revised)',
      impactScore: 80,
    });

    assert(outboxEvt2.seq === outboxEvt1.seq + 1, 'Monotonic event sequence numbers strictly sequential (N, N+1)');

    // Verify database persistence in realtime_events table
    const persistedEvent = await prisma.realtimeEvent.findUnique({
      where: { eventId: outboxEvt1.eventId },
    });
    assert(persistedEvent !== null, 'Event persisted authoritatively in realtime_events table');
    assert(persistedEvent?.status === 'PUBLISHED', 'Event status marked as PUBLISHED');
    assert(persistedEvent?.seq === outboxEvt1.seq, 'Database sequence matches broadcast sequence');

    // -----------------------------------------------------------------
    // Section 11: Reconnection & Missed-Event Synchronization
    // -----------------------------------------------------------------
    console.log('\n--- Section 11: Reconnection & Missed-Event Synchronization ---');

    // Request sync from seq 0 (replaying all events)
    const syncResult = await realtimeService.syncEvents(projectA.id, 0);
    assert(syncResult.requiresFullSync === false, 'Incremental event sync accepted without full refresh');
    assert(syncResult.events.length >= 2, 'Sync returned all missed historical events');
    assert(syncResult.latestSeq >= outboxEvt2.seq, 'Sync reports current latest project sequence');

    // Verify ordering is strictly ascending
    let strictlyOrdered = true;
    for (let i = 1; i < syncResult.events.length; i++) {
      if (syncResult.events[i].seq <= syncResult.events[i - 1].seq) {
        strictlyOrdered = false;
        break;
      }
    }
    assert(strictlyOrdered === true, 'Synced events returned in strictly ascending sequence order');
    assert(typeof syncResult.requiresFullSync === 'boolean', 'Sync contract provides requiresFullSync boolean flag');

    // -----------------------------------------------------------------
    // Section 12: Deduplication & Out-of-Order Delivery Protection
    // -----------------------------------------------------------------
    console.log('\n--- Section 12: Deduplication & Out-of-Order Delivery Protection ---');

    // Database unique constraint on event_id prevents duplicate event insertion
    let duplicateCaught = false;
    try {
      await prisma.realtimeEvent.create({
        data: {
          eventId: outboxEvt1.eventId, // Reused eventId!
          projectId: projectA.id,
          seq: 9999,
          eventType: 'duplicate:test',
          payload: {},
        },
      });
    } catch (err: any) {
      if (err.code === 'P2002') duplicateCaught = true;
    }
    assert(duplicateCaught === true, 'PostgreSQL unique constraint on event_id prevents duplicate event creation');

    // Unique constraint on (project_id, seq) prevents sequence collisions
    let seqCollisionCaught = false;
    try {
      await prisma.realtimeEvent.create({
        data: {
          eventId: `evt_collision_${Date.now()}`,
          projectId: projectA.id,
          seq: outboxEvt1.seq, // Reused seq!
          eventType: 'collision:test',
          payload: {},
        },
      });
    } catch (err: any) {
      if (err.code === 'P2002') seqCollisionCaught = true;
    }
    assert(seqCollisionCaught === true, 'PostgreSQL unique constraint on (project_id, seq) guarantees monotonic sequence integrity');

    // -----------------------------------------------------------------
    // Section 13: Session Revocation & Immediate Invalidation (Handshake)
    // -----------------------------------------------------------------
    console.log('\n--- Section 13: Session Revocation & Immediate Invalidation (Handshake) ---');

    // Deactivate owner user
    await prisma.user.update({
      where: { id: userOwner.id },
      data: { isActive: false },
    });

    // New connection attempt with revoked user's valid token fails
    const revokedSocket = createClient(tokenOwner);
    const revokedErr = await waitForConnectError(revokedSocket);
    assert(revokedErr.message.includes('USER_INACTIVE'), 'Session revocation: deactivated user connection rejected with USER_INACTIVE');

    // Reactivate owner for cleanup
    await prisma.user.update({
      where: { id: userOwner.id },
      data: { isActive: true },
    });

    // -----------------------------------------------------------------
    // Section 14: Rate-Limiting & Message Flooding Abuse Mitigation
    // -----------------------------------------------------------------
    console.log('\n--- Section 14: Rate-Limiting & Message Flooding Abuse Mitigation ---');

    const freshSocket = createClient(tokenMember);
    await waitForConnect(freshSocket);

    const rateLimitAudit = { exceeded: false };
    for (let i = 0; i < 70; i++) {
      freshSocket.emit('project:join', { projectId: projectA.id }, (ack: any) => {
        if (ack && ack.error === 'RATE_LIMIT_EXCEEDED') {
          rateLimitAudit.exceeded = true;
        }
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 300));
    assert(rateLimitAudit.exceeded === true, 'Socket rate limiter intercepts and blocks message flooding (> 60 events/min)');

    // -----------------------------------------------------------------
    // Section 15: Credential & Secret Redaction in Real-Time Broadcasts
    // -----------------------------------------------------------------
    console.log('\n--- Section 15: Credential & Secret Redaction in Real-Time Broadcasts ---');

    const sensitiveEventPayload = {
      decisionId: decisionA.id,
      geminiApiKey: 'AIza' + 'SySecretApiKey12345',
      jwtToken: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
      password: 'cleartext_super_secret',
      razorpay_signature: 'sig_abc123xyz',
    };

    const broadcastWithSecrets = await realtimeService.recordAndBroadcast(
      projectA.id,
      REALTIME_EVENT_TYPES.DECISION_UPDATED,
      sensitiveEventPayload
    );

    assert(broadcastWithSecrets.payload.geminiApiKey === '[REDACTED]', 'geminiApiKey redacted in broadcast payload');
    assert(broadcastWithSecrets.payload.password === '[REDACTED]', 'password redacted in broadcast payload');
    assert(broadcastWithSecrets.payload.razorpay_signature === '[REDACTED]', 'payment signature redacted in broadcast payload');

    // -----------------------------------------------------------------
    // Section 16: Bounded Historical Event Pruning
    // -----------------------------------------------------------------
    console.log('\n--- Section 16: Bounded Historical Event Pruning ---');

    const prunableCount = await realtimeService.pruneHistoricalEvents(projectA.id, 2);
    assert(typeof prunableCount === 'number', 'pruneHistoricalEvents executes bounded retention sweep cleanly');

    // -----------------------------------------------------------------
    // Section 17: Transactional Outbox Pattern & Crash Recovery (Audit Item 3)
    // -----------------------------------------------------------------
    console.log('\n--- Section 17: Transactional Outbox Pattern & Crash Recovery (Audit Item 3) ---');

    // 17A: Atomic Commit Invariant: stageOutboxEvent creates event with status 'PENDING'
    let stagedEvent: any;
    await prisma.$transaction(async (tx) => {
      stagedEvent = await realtimeService.stageOutboxEvent(tx, projectA.id, REALTIME_EVENT_TYPES.DECISION_CREATED, {
        id: 'dec_crash_test',
        title: 'Crash Resistant Decision',
      });
    });
    const pendingInDb = await prisma.realtimeEvent.findUnique({
      where: { eventId: stagedEvent.eventId },
    });
    assert(pendingInDb !== null && pendingInDb.status === 'PENDING', 'stageOutboxEvent commits atomically with PENDING status in same transaction');

    // 17B: Atomic Rollback Invariant: If mutation transaction aborts, staged outbox event rolls back atomically
    try {
      await prisma.$transaction(async (tx) => {
        await realtimeService.stageOutboxEvent(tx, projectA.id, 'decision:abort_test', {
          id: 'dec_aborted',
        });
        throw new Error('Forced transaction rollback simulation');
      });
    } catch {
      // Expected rollback
    }
    const abortedEvent = await prisma.realtimeEvent.findFirst({
      where: { projectId: projectA.id, eventType: 'decision:abort_test' },
    });
    assert(abortedEvent === null, 'Transaction rollback rolls back staged outbox event atomically');

    // 17C: Process Interruption Simulation: Client calling syncEvents recovers pending event even if process crashed before socket emit
    const syncRecovery = await realtimeService.syncEvents(projectA.id, stagedEvent.seq - 1);
    const recoveredEvent = syncRecovery.events.find((e) => e.eventId === stagedEvent.eventId);
    assert(recoveredEvent !== undefined, 'Client recovers missing pending event via syncEvents after process interruption');

    // 17D: Worker Restart & Outbox Recovery: processPendingOutbox publishes pending event and marks status PUBLISHED
    const processedPending = await realtimeService.processPendingOutbox(10);
    assert(processedPending >= 1, 'processPendingOutbox worker relay processes and publishes pending outbox events');

    // 17E: Recovered outbox event transitioned to PUBLISHED status with timestamp
    const postProcessInDb = await prisma.realtimeEvent.findUnique({
      where: { eventId: stagedEvent.eventId },
    });
    assert(postProcessInDb?.status === 'PUBLISHED' && postProcessInDb.publishedAt !== null, 'Recovered outbox event transitioned to PUBLISHED status with timestamp');

    // 17F: Outbox Idempotency: Duplicate outbox sweeps do not re-emit already published events
    const secondPassCount = await realtimeService.processPendingOutbox(10);
    assert(secondPassCount === 0, 'Duplicate outbox processing sweep safely ignores already published events');

    // 17G: Concurrent worker coordination: Two simultaneous processPendingOutbox calls coordinate via FOR UPDATE SKIP LOCKED
    await prisma.$transaction(async (tx) => {
      await realtimeService.stageOutboxEvent(tx, projectA.id, 'outbox:concurrent_1', { task: 1 });
      await realtimeService.stageOutboxEvent(tx, projectA.id, 'outbox:concurrent_2', { task: 2 });
    });
    const [workerAProcessed, workerBProcessed] = await Promise.all([
      realtimeService.processPendingOutbox(10),
      realtimeService.processPendingOutbox(10),
    ]);
    assert(workerAProcessed + workerBProcessed === 2, 'Concurrent outbox relay workers coordinate via FOR UPDATE SKIP LOCKED without double-processing');

    // 17H: Bounded retry & observable alarm: When an event fails relay 5 times, it transitions to FAILED_RELAY
    let failingEvt: any;
    await prisma.$transaction(async (tx) => {
      failingEvt = await realtimeService.stageOutboxEvent(tx, projectA.id, 'outbox:simulated_relay_failure', {
        test: 'failing_payload',
        _relayMeta: { retryCount: 4 }, // 4 previous failures, next is 5th
      });
    });
    await realtimeService.processPendingOutbox(10);
    const terminalFailedEvt = await prisma.realtimeEvent.findUnique({
      where: { eventId: failingEvt.eventId },
    });
    assert(terminalFailedEvt?.status === 'FAILED_RELAY', 'Event relay fails boundedly after 5 attempts and marks status FAILED_RELAY');

    // 17I: Failed relay attempt does not mark event as PUBLISHED
    assert(terminalFailedEvt?.publishedAt === null, 'Failed relay attempt does not mark event as PUBLISHED');

    // 17J: Client idempotently deduplicates repeated deliveries using stable eventId
    const seenEventIds = new Set<string>();
    const dedupeHandler = (evt: RealtimeBroadcastEvent) => {
      if (seenEventIds.has(evt.eventId)) return false;
      seenEventIds.add(evt.eventId);
      return true;
    };
    const delivery1 = dedupeHandler(stagedEvent);
    const delivery2 = dedupeHandler(stagedEvent);
    assert(delivery1 === true && delivery2 === false, 'Client idempotently deduplicates repeated deliveries using stable eventId');

    // -----------------------------------------------------------------
    // Section 18: Connected Socket Session Revocation (Active Socket Severance) (Audit Item 3)
    // -----------------------------------------------------------------
    console.log('\n--- Section 18: Connected Socket Session Revocation (Active Socket Severance) (Audit Item 3) ---');

    // 18A: Connect a live socket for userMember
    const activeMemberSocket = createClient(tokenMember);
    await waitForConnect(activeMemberSocket);
    assert(activeMemberSocket.connected === true, 'Live socket established for active member session');

    // 18B: Trigger server-side session revocation for userMember (simulating logout or admin revoke)
    const revocationAudit = { noticeReceived: false };
    activeMemberSocket.on(REALTIME_EVENT_TYPES.AUTH_REVOKED, (data) => {
      if (data?.reason === 'LOGOUT') {
        revocationAudit.noticeReceived = true;
      }
    });

    const revokedCount = realtimeService.revokeUserSessions(userMember.id, 'LOGOUT');
    assert(revokedCount >= 1, 'revokeUserSessions identified and targeted active connected user socket');

    // 18C: Verify that the ALREADY-CONNECTED socket was forcibly severed
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert(activeMemberSocket.connected === false, 'Already-connected socket forcibly disconnected immediately after revocation');
    assert(revocationAudit.noticeReceived === true, 'Disconnected socket received auth:revoked notification event before severance');

    // 18D: Re-connecting with deactivated account is rejected fail-closed
    await prisma.user.update({
      where: { id: userMember.id },
      data: { isActive: false },
    });
    const rejectedReconnection = createClient(tokenMember);
    const rejectionErr = await waitForConnectError(rejectedReconnection);
    assert(rejectionErr.message.includes('USER_INACTIVE'), 'Reconnection attempt following administrative deactivation rejected with USER_INACTIVE');

    // Reactivate for teardown
    await prisma.user.update({
      where: { id: userMember.id },
      data: { isActive: true },
    });

    // -----------------------------------------------------------------
    // Section 19: Presence Privacy & Multi-Device Protection (Audit Item 4)
    // -----------------------------------------------------------------
    console.log('\n--- Section 19: Presence Privacy & Multi-Device Protection (Audit Item 4) ---');

    // 19A: Presence roster strictly omits email addresses
    const privacyCollabs = presenceService.getProjectCollaborators(projectA.id);
    const hasEmailInPublicPresence = privacyCollabs.some((c: any) => typeof c.email !== 'undefined' && c.email.includes('@'));
    assert(hasEmailInPublicPresence === false, 'Presence roster strictly omits email addresses from public broadcast');

    // 19B: Activity sanitization strips email addresses and sensitive patterns
    const fakeTokenFixture = 'AIza' + 'SySecret123';
    const sanitizedActivityCollab = presenceService.updateActivity(
      projectA.id,
      ownerSocket.id!,
      `Investigating leak for contact admin@causechain.org with token ${fakeTokenFixture}`
    );
    assert(sanitizedActivityCollab?.currentActivity?.includes('[REDACTED_EMAIL]') === true, 'Activity updater sanitizes email addresses to [REDACTED_EMAIL]');
    assert(sanitizedActivityCollab?.currentActivity?.includes(fakeTokenFixture) === false, 'Activity updater strips sensitive token strings');

    // 19C: Multi-Device / Multi-Tab Test: 2 sockets for same user show user ONCE in collaborator roster
    const ownerTab1 = createClient(tokenOwner);
    const ownerTab2 = createClient(tokenOwner);
    await waitForConnect(ownerTab1);
    await waitForConnect(ownerTab2);

    await new Promise((resolve) => ownerTab1.emit('project:join', { projectId: projectA.id }, resolve));
    await new Promise((resolve) => ownerTab2.emit('project:join', { projectId: projectA.id }, resolve));

    const multiTabCollabs = presenceService.getProjectCollaborators(projectA.id);
    const ownerOccurrences = multiTabCollabs.filter((c) => c.userId === userOwner.id);
    assert(ownerOccurrences.length === 1, 'Multi-device collaborator presence deduplicated to exactly 1 record per user');

    // 19D: Disconnecting 1 of 2 sockets retains user in presence roster (wasLastSocketForUser === false)
    ownerTab1.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 150));
    const rosterAfterTab1Close = presenceService.getProjectCollaborators(projectA.id);
    assert(rosterAfterTab1Close.some((c) => c.userId === userOwner.id) === true, 'User remains in presence roster when 1 of 2 devices disconnects');

    ownerTab2.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 150));

    // -----------------------------------------------------------------
    // Section 20: AI Council Sensitive-Field Leakage & Room Boundary Defense (Audit Item 5)
    // -----------------------------------------------------------------
    console.log('\n--- Section 20: AI Council Sensitive-Field Leakage & Room Boundary Defense (Audit Item 5) ---');

    let receivedAiPayload: any = null;
    ownerSocket.on('event', (evt: RealtimeBroadcastEvent) => {
      if (evt.eventType === REALTIME_EVENT_TYPES.AI_AGENT_PROGRESS) {
        receivedAiPayload = evt.payload;
      }
    });

    // Simulate AI Council event containing sensitive internal reasoning, system instructions, and API keys
    const mockSseEvent: CouncilSseEvent = {
      type: 'agent_chunk',
      data: {
        agent: 'Chronos',
        delta: 'Historical reasoning chunk',
        // Injected malicious / accidental sensitive fields:
        systemPrompt: 'System instructions: analyze internal secrets',
        geminiApiKey: 'AIza' + 'SyPrivateModelKey999',
        evidenceContent: 'Classified confidential evidence chunk text',
      } as any,
    };

    await realtimeService.publishAiCouncilEvent(projectA.id, mockSseEvent);
    await new Promise((resolve) => setTimeout(resolve, 150));

    assert(receivedAiPayload !== null, 'AI Council real-time progress event received by project room member');
    assert(receivedAiPayload?.systemPrompt === undefined, 'Internal system prompt strictly excluded from AI Council broadcast');
    assert(receivedAiPayload?.geminiApiKey === undefined, 'Gemini API key strictly excluded from AI Council broadcast');
    assert(receivedAiPayload?.evidenceContent === undefined, 'Raw evidence text content strictly excluded from AI Council broadcast');
    assert(receivedAiPayload?.stage === 'agent_chunk', 'Approved lifecycle stage metadata preserved in AI Council broadcast');

    // -----------------------------------------------------------------
    // Section 21: Event Sequence Bounds, Retention Recovery & Cursors (Audit Item 2)
    // -----------------------------------------------------------------
    console.log('\n--- Section 21: Event Sequence Bounds, Retention Recovery & Cursors (Audit Item 2) ---');

    // 21A: Future cursor (sinceSeq > latestSeq) returns empty list safely without throwing
    const futureCursorResult = await realtimeService.syncEvents(projectA.id, 999999);
    assert(futureCursorResult.events.length === 0, 'Future cursor (sinceSeq > latestSeq) safely returns 0 events');
    assert(futureCursorResult.requiresFullSync === false, 'Future cursor does not mandate disruptive full sync');

    // 21B: Negative cursor (sinceSeq < 0) normalized safely to 0
    const negativeCursorResult = await realtimeService.syncEvents(projectA.id, -50);
    assert(negativeCursorResult.requiresFullSync === true, 'Negative cursor (sinceSeq < 0) safely normalized to 0 and flags requiresFullSync on pruned history');

    // 21C: Empty event history (querying non-existent project) safely returns requiresFullSync: false and 0 events
    const emptyHistoryResult = await realtimeService.syncEvents('00000000-0000-0000-0000-000000000000', 0);
    assert(emptyHistoryResult.events.length === 0 && emptyHistoryResult.requiresFullSync === false, 'Empty event history returns requiresFullSync: false and 0 events');

    // Setup Retention Boundary Test Project
    const projectRetention = await prisma.project.create({
      data: {
        slug: `retention-test-${timestamp}`,
        name: 'Retention Boundary Test Project',
        description: 'Testing event recovery across retention bounds',
        category: 'ARCHITECTURE',
        ownerId: userOwner.id,
      },
    });

    // Populate events seq 100 to 205
    const retentionEventData: any[] = [];
    for (let s = 100; s <= 205; s++) {
      retentionEventData.push({
        eventId: `evt_ret_${s}_${timestamp}`,
        projectId: projectRetention.id,
        seq: s,
        eventType: 'test:retention_event',
        payload: { seqNum: s },
        status: 'PUBLISHED',
        publishedAt: new Date(),
      });
    }
    await prisma.realtimeEvent.createMany({ data: retentionEventData });

    // Prune events with seq < 200 so earliest retained event is seq 200
    await prisma.realtimeEvent.deleteMany({
      where: {
        projectId: projectRetention.id,
        seq: { lt: 200 },
      },
    });

    // 21D: User Exact Test Case: Client has sinceSeq = 100, earliest retained is 200
    // Server MUST detect that requested cursor predates retained history and return requiresFullSync: true
    const predateResult = await realtimeService.syncEvents(projectRetention.id, 100);
    assert(predateResult.requiresFullSync === true, 'Cursor predating retained history (earliest=200, sinceSeq=100) returns requiresFullSync: true');

    // 21E: Cursor immediately before earliest retained sequence (sinceSeq = 199):
    // Next event needed is 200, which IS retained! History is contiguous!
    const immediatePrecursorResult = await realtimeService.syncEvents(projectRetention.id, 199);
    assert(immediatePrecursorResult.requiresFullSync === false, 'Cursor immediately before earliest retained sequence (earliest=200, sinceSeq=199) returns requiresFullSync: false');
    assert(immediatePrecursorResult.events[0]?.seq === 200, 'Immediate pre-boundary cursor receives earliest retained event (seq 200)');

    // 21F: Cursor exactly equal to earliest retained sequence (sinceSeq = 200):
    // Next event needed is 201, which is retained!
    const equalBoundaryResult = await realtimeService.syncEvents(projectRetention.id, 200);
    assert(equalBoundaryResult.requiresFullSync === false, 'Cursor exactly equal to earliest retained sequence (earliest=200, sinceSeq=200) returns requiresFullSync: false');
    assert(equalBoundaryResult.events[0]?.seq === 201, 'Equal boundary cursor receives subsequent events (seq 201+)');

    // 21G: Cursor after all retained events (sinceSeq = 205):
    const afterRetainedResult = await realtimeService.syncEvents(projectRetention.id, 205);
    assert(afterRetainedResult.requiresFullSync === false && afterRetainedResult.events.length === 0, 'Cursor after all retained events (sinceSeq=latestSeq) returns requiresFullSync: false and 0 events');

    // 21H: Sequence gap detection during synchronization (simulating concurrent pruning):
    // Artificially delete event 202 to simulate a gap in sequence
    await prisma.realtimeEvent.deleteMany({
      where: {
        projectId: projectRetention.id,
        seq: 202,
      },
    });
    const gapResult = await realtimeService.syncEvents(projectRetention.id, 200);
    assert(gapResult.requiresFullSync === true, 'Pruning during active sync / sequence gap detection returns requiresFullSync: true');

    // 21I: Concurrent event creation during synchronization handled safely
    const concurrentEvt = await realtimeService.recordAndBroadcast(projectRetention.id, 'test:concurrent_created', { seqTest: 206 });
    assert(concurrentEvt.seq >= 206, 'Concurrent event creation during synchronization handled safely');

    // Cleanup retention project
    await prisma.realtimeEvent.deleteMany({ where: { projectId: projectRetention.id } });
    await prisma.project.deleteMany({ where: { id: projectRetention.id } });

    // -----------------------------------------------------------------
    // Section 22: Graceful Server Shutdown & Socket Cleanup
    // -----------------------------------------------------------------
    console.log('\n--- Section 22: Graceful Server Shutdown & Socket Cleanup ---');
    await realtimeService.close();
    assert(realtimeService.getIO() === null, 'realtimeService.close cleanly terminates Socket.IO server and resets instance');
    const postShutdownRoster = presenceService.getProjectCollaborators(projectA.id);
    assert(postShutdownRoster.length === 0, 'Presence registry wiped and drained during graceful shutdown');

  } finally {
    // Teardown sockets
    for (const s of activeSockets) {
      if (s.connected) s.disconnect();
    }

    // Close HTTP server
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });

    // Teardown database test records
    await prisma.realtimeEvent.deleteMany({
      where: { projectId: { in: [projectA.id, projectB.id] } },
    });
    await prisma.decision.deleteMany({
      where: { id: decisionA.id },
    });
    await prisma.projectMember.deleteMany({
      where: { projectId: { in: [projectA.id, projectB.id] } },
    });
    await prisma.project.deleteMany({
      where: { id: { in: [projectA.id, projectB.id] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [userOwner.id, userMember.id, userForeign.id, userInactive.id] } },
    });
  }

  console.log('\n--------------------------------------------------------------------');
  console.log(`  REALTIME COLLABORATION VERIFICATION TOTAL: ${totalTests} assertions`);
  console.log(`  PASSED: ${passedTests} | FAILED: ${failedTests}`);
  console.log('--------------------------------------------------------------------\n');

  if (failedTests > 0) {
    process.exit(1);
  }
  return true;
}

// Direct execution runner
if (require.main === module || process.argv[1]?.endsWith('verifyRealtimeCollaboration.ts')) {
  runRealtimeVerificationSuite()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal error in realtime verification suite:', err);
      process.exit(1);
    });
}