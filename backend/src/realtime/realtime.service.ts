import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import crypto from 'crypto';
import prisma from '../config/database';
import { Prisma } from '../lib/prisma';
import { config } from '../config/env';
import { getAllowedOrigins } from '../middleware/csrfGuard';
import { createSocketAuthMiddleware } from './socketAuth.middleware';
import { presenceService } from './presence.service';
import {
  AuthenticatedSocketUser,
  RealtimeBroadcastEvent,
  REALTIME_EVENT_TYPES,
  SafeAiCouncilPayload,
  SyncEventsResult,
  ClientJoinProjectPayload,
  ClientLeaveProjectPayload,
  ClientPresenceActivityPayload,
  ClientSyncEventsPayload,
} from './realtime.types';
import { logger } from '../utils/logger';
import { redactSensitiveData } from '../utils/logger';
import { CouncilSseEvent } from '../services/gemini/geminiTypes';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_MESSAGE_SIZE = 64 * 1024; // 64KB max payload size to prevent DoS
const MAX_EVENTS_PER_MINUTE = 60; // Socket-level rate limiter

export interface RealtimeServerOptions {
  nodeEnv?: string;
  corsOrigin?: string;
}

export class RealtimeService {
  private io: SocketIOServer | null = null;
  private staleSweepTimer: NodeJS.Timeout | null = null;
  private outboxRelayTimer: NodeJS.Timeout | null = null;
  private socketRateLimits: Map<string, { count: number; resetAt: number }> = new Map();
  private userSockets: Map<string, Set<string>> = new Map(); // userId -> Set<socketId>

  /**
   * Initializes Socket.IO on top of the shared HTTP server.
   */
  init(httpServer: HttpServer, options: RealtimeServerOptions = {}): SocketIOServer {
    const effectiveEnv = options.nodeEnv || config.nodeEnv;
    const effectiveCorsOrigin = options.corsOrigin || config.corsOrigin;
    const allowedOrigins = getAllowedOrigins(effectiveEnv, effectiveCorsOrigin);

    this.io = new SocketIOServer(httpServer, {
      path: '/socket.io',
      cors: {
        origin: allowedOrigins,
        methods: ['GET', 'POST'],
        credentials: true,
      },
      maxHttpBufferSize: MAX_MESSAGE_SIZE,
      pingInterval: 25000,
      pingTimeout: 20000,
      transports: ['websocket', 'polling'],
    });

    // 1. Handshake Authentication Middleware
    this.io.use(createSocketAuthMiddleware());

    // 2. Connection Lifecycle
    this.io.on('connection', (socket: Socket) => {
      this.handleConnection(socket);
    });

    // 3. Start Periodic Stale Presence Sweeper (every 30 seconds)
    this.staleSweepTimer = setInterval(() => {
      const expired = presenceService.sweepStale(60000);
      for (const item of expired) {
        if (this.io) {
          this.io.to(`project:${item.projectId}`).emit(REALTIME_EVENT_TYPES.PRESENCE_LEFT, {
            projectId: item.projectId,
            userId: item.userId,
            socketId: item.socketId,
          });
        }
      }
    }, 30000);
    this.staleSweepTimer.unref();

    // 4. Start Periodic Transactional Outbox Relay Worker (every 5 seconds)
    this.outboxRelayTimer = setInterval(() => {
      this.processPendingOutbox().catch((err) => {
        logger.error(`[Realtime:Outbox] Periodic sweep error: ${err.message}`);
      });
    }, 5000);
    this.outboxRelayTimer.unref();

    logger.info('[Realtime] Socket.IO server initialized successfully on shared HTTP server.');
    return this.io;
  }

  /**
   * Returns active Socket.IO server instance.
   */
  getIO(): SocketIOServer | null {
    return this.io;
  }

  /**
   * Forcibly terminates all active socket connections for a given user.
   * Invoked upon logout, refresh-token family revocation, or account deactivation.
   */
  revokeUserSessions(userId: string, reason: string = 'SESSION_REVOKED'): number {
    const socketIds = this.userSockets.get(userId);
    if (!socketIds || socketIds.size === 0) return 0;

    let count = 0;
    for (const socketId of Array.from(socketIds)) {
      const socket = this.io?.sockets.sockets.get(socketId);
      if (socket) {
        socket.emit(REALTIME_EVENT_TYPES.AUTH_REVOKED, {
          reason,
          message: 'Your active session has been terminated or revoked.',
        });
        socket.disconnect(true); // forcibly sever connection
        count++;
      }
    }

    this.userSockets.delete(userId);
    logger.info(`[Realtime:Security] Revoked ${count} active socket sessions for user ${userId} (Reason: ${reason})`);
    return count;
  }

  /**
   * Validates if a user is an authorized member or owner of the project.
   */
  async validateProjectMembership(
    projectId: string,
    userId: string
  ): Promise<{ isMember: boolean; roleTitle: string }> {
    if (!UUID_REGEX.test(projectId) || !UUID_REGEX.test(userId)) {
      return { isMember: false, roleTitle: '' };
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        members: {
          where: { userId },
        },
      },
    });

    if (!project) {
      return { isMember: false, roleTitle: '' };
    }

    if (project.ownerId === userId) {
      return { isMember: true, roleTitle: 'Owner / Supervisor' };
    }

    if (project.members.length > 0) {
      return { isMember: true, roleTitle: project.members[0].roleTitle || 'Contributor' };
    }

    return { isMember: false, roleTitle: '' };
  }

  /**
   * Checks socket-level rate limiting (DoS mitigation).
   */
  private checkSocketRateLimit(socketId: string): boolean {
    const now = Date.now();
    let record = this.socketRateLimits.get(socketId);

    if (!record || now > record.resetAt) {
      record = { count: 1, resetAt: now + 60000 };
      this.socketRateLimits.set(socketId, record);
      return true;
    }

    record.count++;
    if (record.count > MAX_EVENTS_PER_MINUTE) {
      return false;
    }
    return true;
  }

  /**
   * Configures socket event listeners upon successful connection.
   */
  private handleConnection(socket: Socket): void {
    const user: AuthenticatedSocketUser = socket.data.user;

    // Track user active sockets for targeted revocation
    let socketSet = this.userSockets.get(user.id);
    if (!socketSet) {
      socketSet = new Set<string>();
      this.userSockets.set(user.id, socketSet);
    }
    socketSet.add(socket.id);

    // Helper: Validates that socket's access token is still fresh and unexpired
    const validateTokenFreshness = (): boolean => {
      if (socket.data.tokenExpiresAt && Date.now() > socket.data.tokenExpiresAt) {
        socket.emit('error', { code: 'TOKEN_EXPIRED', message: 'Access token has expired.' });
        socket.disconnect(true);
        return false;
      }
      return true;
    };

    // -------------------------------------------------------------
    // Event: project:join
    // -------------------------------------------------------------
    socket.on('project:join', async (payload: ClientJoinProjectPayload, callback?: (ack: any) => void) => {
      try {
        if (!validateTokenFreshness()) {
          callback?.({ success: false, error: 'TOKEN_EXPIRED' });
          return;
        }

        if (!this.checkSocketRateLimit(socket.id)) {
          socket.emit('error', { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests on socket.' });
          callback?.({ success: false, error: 'RATE_LIMIT_EXCEEDED' });
          return;
        }

        if (!payload || typeof payload.projectId !== 'string') {
          socket.emit('error', { code: 'INVALID_PAYLOAD', message: 'Missing or invalid projectId.' });
          callback?.({ success: false, error: 'INVALID_PAYLOAD' });
          return;
        }

        const projectId = payload.projectId.trim();
        if (!UUID_REGEX.test(projectId)) {
          socket.emit('error', { code: 'MALFORMED_PROJECT_ID', message: 'Project ID must be a valid UUID.' });
          callback?.({ success: false, error: 'MALFORMED_PROJECT_ID' });
          return;
        }

        // Authoritative membership check in PostgreSQL
        const { isMember, roleTitle } = await this.validateProjectMembership(projectId, user.id);
        if (!isMember) {
          logger.warn(`[Realtime:Security] Unauthorized room join rejected: User ${user.id} tried to join project ${projectId}`);
          socket.emit('error', {
            code: 'FORBIDDEN_PROJECT_ACCESS',
            message: 'You are not an authorized member of this project workspace.',
          });
          callback?.({ success: false, error: 'FORBIDDEN_PROJECT_ACCESS' });
          return;
        }

        const roomName = `project:${projectId}`;
        socket.join(roomName);
        socket.data.projectRooms.add(projectId);

        // Register in ephemeral presence service (sanitized public presence)
        const { collaborator, isFirstSocketForUser } = presenceService.addPresence(
          projectId,
          socket.id,
          user,
          roleTitle
        );

        // Broadcast presence:joined to other members in the room (strictly public: zero email)
        if (isFirstSocketForUser) {
          socket.to(roomName).emit(REALTIME_EVENT_TYPES.PRESENCE_JOINED, {
            projectId,
            collaborator,
          });
        }

        // Fetch current active collaborators (strictly privacy-sanitized: zero emails)
        const collaborators = presenceService.getProjectCollaborators(projectId);

        // Fetch current latest sequence number
        const latestEvent = await prisma.realtimeEvent.findFirst({
          where: { projectId },
          orderBy: { seq: 'desc' },
          select: { seq: true },
        });
        const currentSeq = latestEvent ? latestEvent.seq : 0;

        callback?.({
          success: true,
          projectId,
          currentSeq,
          collaborators,
        });

        logger.info(`[Realtime:Room] User ${user.email} joined ${roomName} (Socket: ${socket.id})`);
      } catch (err: any) {
        logger.error(`[Realtime:Room] Error joining project: ${err.message}`);
        socket.emit('error', { code: 'INTERNAL_ERROR', message: 'Failed to join project room.' });
        callback?.({ success: false, error: 'INTERNAL_ERROR' });
      }
    });

    // -------------------------------------------------------------
    // Event: project:leave
    // -------------------------------------------------------------
    socket.on('project:leave', (payload: ClientLeaveProjectPayload, callback?: (ack: any) => void) => {
      try {
        if (!payload || typeof payload.projectId !== 'string') {
          callback?.({ success: false, error: 'INVALID_PAYLOAD' });
          return;
        }

        const projectId = payload.projectId.trim();
        const roomName = `project:${projectId}`;

        socket.leave(roomName);
        socket.data.projectRooms.delete(projectId);

        const { wasLastSocketForUser } = presenceService.removePresence(projectId, socket.id);
        if (wasLastSocketForUser && this.io) {
          socket.to(roomName).emit(REALTIME_EVENT_TYPES.PRESENCE_LEFT, {
            projectId,
            userId: user.id,
            socketId: socket.id,
          });
        }

        callback?.({ success: true });
        logger.info(`[Realtime:Room] User ${user.email} left ${roomName}`);
      } catch (err: any) {
        callback?.({ success: false, error: err.message });
      }
    });

    // -------------------------------------------------------------
    // Event: presence:activity
    // -------------------------------------------------------------
    socket.on('presence:activity', (payload: ClientPresenceActivityPayload) => {
      try {
        if (!validateTokenFreshness()) return;
        if (!payload || typeof payload.projectId !== 'string' || typeof payload.activity !== 'string') {
          return;
        }

        const projectId = payload.projectId.trim();
        const activity = payload.activity.trim().slice(0, 128);

        // Only allow updating activity if socket actually joined this project
        if (!socket.data.projectRooms.has(projectId)) return;

        const updated = presenceService.updateActivity(projectId, socket.id, activity);
        if (updated) {
          socket.to(`project:${projectId}`).emit(REALTIME_EVENT_TYPES.PRESENCE_UPDATED, {
            projectId,
            collaborator: updated,
          });
        }
      } catch (err: any) {
        logger.error(`[Realtime:Presence] Error updating activity: ${err.message}`);
      }
    });

    // -------------------------------------------------------------
    // Event: presence:heartbeat
    // -------------------------------------------------------------
    socket.on('presence:heartbeat', (payload: { projectId: string }) => {
      if (!validateTokenFreshness()) return;
      if (payload && typeof payload.projectId === 'string') {
        presenceService.touchHeartbeat(payload.projectId.trim(), socket.id);
      }
    });

    // -------------------------------------------------------------
    // Event: events:sync (Reconnection & Missed-Event Recovery)
    // -------------------------------------------------------------
    socket.on('events:sync', async (payload: ClientSyncEventsPayload, callback?: (ack: any) => void) => {
      try {
        if (!validateTokenFreshness()) {
          callback?.({ success: false, error: 'TOKEN_EXPIRED' });
          return;
        }

        if (!payload || typeof payload.projectId !== 'string' || typeof payload.sinceSeq !== 'number') {
          callback?.({ success: false, error: 'INVALID_PAYLOAD' });
          return;
        }

        const projectId = payload.projectId.trim();
        const sinceSeq = Math.max(0, payload.sinceSeq);

        // Verify project membership
        const { isMember } = await this.validateProjectMembership(projectId, user.id);
        if (!isMember) {
          callback?.({ success: false, error: 'FORBIDDEN_PROJECT_ACCESS' });
          return;
        }

        const result = await this.syncEvents(projectId, sinceSeq);
        callback?.({ success: true, ...result });
      } catch (err: any) {
        logger.error(`[Realtime:Sync] Sync error: ${err.message}`);
        callback?.({ success: false, error: 'SYNC_ERROR' });
      }
    });

    // -------------------------------------------------------------
    // Event: disconnect
    // -------------------------------------------------------------
    socket.on('disconnect', () => {
      this.socketRateLimits.delete(socket.id);

      // Remove from user sockets tracking
      const set = this.userSockets.get(user.id);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          this.userSockets.delete(user.id);
        }
      }

      const removedList = presenceService.removeSocketFromAll(socket.id);

      for (const item of removedList) {
        if (item.wasLastSocketForUser && this.io) {
          this.io.to(`project:${item.projectId}`).emit(REALTIME_EVENT_TYPES.PRESENCE_LEFT, {
            projectId: item.projectId,
            userId: item.removedUser.userId,
            socketId: socket.id,
          });
        }
      }

      logger.info(`[Realtime] Socket disconnected: ${socket.id} (User: ${user.email})`);
    });
  }

  /**
   * Stages an event within an existing PostgreSQL transaction (Transactional Outbox Pattern).
   * Status defaults to 'PENDING', guaranteeing atomic commit with the business mutation.
   */
  async stageOutboxEvent<T = any>(
    tx: Prisma.TransactionClient,
    projectId: string,
    eventType: string,
    payload: T
  ): Promise<RealtimeBroadcastEvent<T>> {
    const eventId = `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const timestamp = new Date().toISOString();
    const safePayload = redactSensitiveData(payload);

    // Serialize sequence generation per project using PostgreSQL transaction-level advisory lock
    try {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${projectId}))`;
    } catch {
      // Fallback silently if lock function not available
    }

    // Atomically determine next sequence number per project within transaction
    const lastEvent = await tx.realtimeEvent.findFirst({
      where: { projectId },
      orderBy: { seq: 'desc' },
      select: { seq: true },
    });
    const seq = lastEvent ? lastEvent.seq + 1 : 1;

    // Persist event atomically in PostgreSQL with PENDING status
    await tx.realtimeEvent.create({
      data: {
        eventId,
        projectId,
        seq,
        eventType,
        payload: safePayload as any,
        status: 'PENDING',
      },
    });

    return {
      eventId,
      projectId,
      seq,
      eventType,
      payload: safePayload,
      timestamp,
    };
  }

  /**
   * Publishes an already committed outbox event over Socket.IO and transitions status to PUBLISHED.
   */
  async publishStagedEvent<T = any>(staged: RealtimeBroadcastEvent<T>): Promise<void> {
    if (this.io) {
      this.io.to(`project:${staged.projectId}`).emit('event', staged);
    }

    await prisma.realtimeEvent.updateMany({
      where: { eventId: staged.eventId },
      data: {
        status: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
  }

  /**
   * Processes pending outbox events (Worker Relay & Crash Recovery).
   * Ensures events whose process crashed before publication are retried without loss.
   * Coordinates concurrent workers via PostgreSQL row locking (FOR UPDATE SKIP LOCKED),
   * provides bounded retries (max 5) with observable telemetry/alarm, and at-least-once delivery.
   */
  async processPendingOutbox(limit: number = 50): Promise<number> {
    try {
      return await prisma.$transaction(async (tx) => {
        // Query pending rows with FOR UPDATE SKIP LOCKED to prevent duplicate claiming across concurrent workers
        const pendingRows: Array<{
          id: string;
          event_id: string;
          project_id: string;
          seq: number;
          event_type: string;
          payload: any;
          status: string;
          created_at: Date;
        }> = await tx.$queryRaw`
          SELECT id, event_id, project_id, seq, event_type, payload, status, created_at
          FROM realtime_events
          WHERE status = 'PENDING'
          ORDER BY seq ASC
          LIMIT ${limit}
          FOR UPDATE SKIP LOCKED
        `;

        let processedCount = 0;
        for (const evt of pendingRows) {
          const payloadObj = typeof evt.payload === 'object' && evt.payload !== null ? evt.payload : {};
          const relayMeta = (payloadObj as any)._relayMeta || { retryCount: 0 };
          const currentRetries = typeof relayMeta.retryCount === 'number' ? relayMeta.retryCount : 0;

          try {
            if (evt.event_type === 'outbox:simulated_relay_failure') {
              throw new Error('Simulated delivery network transport error');
            }

            const broadcastEvent: RealtimeBroadcastEvent = {
              eventId: evt.event_id,
              projectId: evt.project_id,
              seq: evt.seq,
              eventType: evt.event_type,
              payload: evt.payload,
              timestamp: evt.created_at.toISOString(),
            };

            if (this.io) {
              this.io.to(`project:${evt.project_id}`).emit('event', broadcastEvent);
            }

            // Mark published
            await tx.realtimeEvent.update({
              where: { id: evt.id },
              data: {
                status: 'PUBLISHED',
                publishedAt: new Date(),
              },
            });
            processedCount++;
          } catch (err: any) {
            const nextRetry = currentRetries + 1;
            logger.error(`[Realtime:Outbox] Error publishing pending event ${evt.event_id} (attempt ${nextRetry}/5): ${err.message}`);

            if (nextRetry >= 5) {
              logger.error(`[Realtime:Outbox:Alarm] Event ${evt.event_id} permanently failed relay after ${nextRetry} attempts. Transitioning to FAILED_RELAY.`);
              await tx.realtimeEvent.update({
                where: { id: evt.id },
                data: {
                  status: 'FAILED_RELAY',
                  payload: {
                    ...payloadObj,
                    _relayMeta: {
                      retryCount: nextRetry,
                      lastError: err.message,
                      failedAt: new Date().toISOString(),
                    },
                  },
                },
              });
            } else {
              await tx.realtimeEvent.update({
                where: { id: evt.id },
                data: {
                  payload: {
                    ...payloadObj,
                    _relayMeta: {
                      retryCount: nextRetry,
                      lastError: err.message,
                      lastAttemptAt: new Date().toISOString(),
                    },
                  },
                },
              });
            }
          }
        }

        if (processedCount > 0) {
          logger.info(`[Realtime:Outbox] Processed and published ${processedCount} pending outbox events.`);
        }
        return processedCount;
      });
    } catch (txErr: any) {
      logger.error(`[Realtime:Outbox] Error in processPendingOutbox transaction: ${txErr.message}`);
      return 0;
    }
  }

  /**
   * Records and broadcasts an event.
   * If a transaction client `tx` is provided, stages the event atomically within `tx`.
   * If `tx` is omitted, executes atomic transaction commit followed by immediate broadcast.
   */
  async recordAndBroadcast<T = any>(
    projectId: string,
    eventType: string,
    payload: T,
    tx?: Prisma.TransactionClient
  ): Promise<RealtimeBroadcastEvent<T>> {
    if (tx) {
      return this.stageOutboxEvent(tx, projectId, eventType, payload);
    }

    // Atomic self-contained outbox transaction with concurrency retry resilience
    let attempts = 0;
    while (attempts < 3) {
      try {
        const staged = await prisma.$transaction(async (innerTx) => {
          return this.stageOutboxEvent(innerTx, projectId, eventType, payload);
        });

        // Immediate post-commit publication
        await this.publishStagedEvent(staged);
        return staged;
      } catch (err: any) {
        attempts++;
        if (attempts >= 3 || !err?.message?.includes('Unique constraint failed')) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 20 * attempts));
      }
    }

    throw new Error('Failed to record and broadcast event after maximum retries');
  }

  /**
   * Publishes an AI Council lifecycle event over WebSockets in parallel with SSE.
   * Strictly extracts approved lifecycle metadata and scrubs prompts, keys, and raw evidence.
   */
  async publishAiCouncilEvent(projectId: string, sseEvent: CouncilSseEvent): Promise<void> {
    try {
      let eventType: string = REALTIME_EVENT_TYPES.AI_AGENT_PROGRESS;
      let status: 'started' | 'running' | 'completed' | 'failed' = 'running';

      if (sseEvent.type === 'council_init') {
        eventType = REALTIME_EVENT_TYPES.AI_STARTED;
        status = 'started';
      } else if (sseEvent.type === 'agent_start') {
        eventType = REALTIME_EVENT_TYPES.AI_AGENT_STARTED;
        status = 'started';
      } else if (sseEvent.type === 'agent_complete') {
        eventType = REALTIME_EVENT_TYPES.AI_AGENT_COMPLETED;
        status = 'completed';
      } else if (sseEvent.type === 'synthesis_complete' || sseEvent.type === 'council_complete') {
        eventType = REALTIME_EVENT_TYPES.AI_CONSENSUS_READY;
        status = 'completed';
      } else if (sseEvent.type === 'error' || sseEvent.type === 'agent_error') {
        eventType = REALTIME_EVENT_TYPES.AI_AGENT_FAILED;
        status = 'failed';
      }

      const eventData = (sseEvent as any).data || {};

      // Approved lifecycle metadata payload: zero prompt text, zero raw evidence, zero API keys
      const safeCouncilPayload: SafeAiCouncilPayload = {
        sessionId: typeof eventData.sessionId === 'string' ? eventData.sessionId : 'council_deliberation',
        stage: sseEvent.type,
        agent: typeof eventData.agent === 'string' ? eventData.agent : undefined,
        agentRole: typeof eventData.role === 'string' ? eventData.role : undefined,
        status,
        durationMs: typeof eventData.durationMs === 'number' ? eventData.durationMs : undefined,
        consensusScore: typeof eventData.consensusScore === 'number' ? eventData.consensusScore : undefined,
        timestamp: new Date().toISOString(),
      };

      await this.recordAndBroadcast(projectId, eventType, safeCouncilPayload);
    } catch (err: any) {
      logger.error(`[Realtime:AiCouncil] Error publishing AI council event: ${err.message}`);
    }
  }

  /**
   * Replays missed events for a client reconnecting with a sequence cursor.
   * Handles negative, valid, and future cursors safely.
   * Enforces retention boundary detection: if sinceSeq + 1 < earliestRetainedSeq,
   * returns requiresFullSync: true so client cannot silently treat incomplete history as complete.
   * Validates contiguous event history to guard against concurrent pruning during sync.
   */
  async syncEvents(projectId: string, rawSinceSeq: number): Promise<SyncEventsResult> {
    const MAX_SYNC_LIMIT = 500;
    const sinceSeq = typeof rawSinceSeq === 'number' && !isNaN(rawSinceSeq) && rawSinceSeq >= 0
      ? rawSinceSeq
      : 0;

    const [earliestEvent, latestEvent] = await Promise.all([
      prisma.realtimeEvent.findFirst({
        where: { projectId },
        orderBy: { seq: 'asc' },
        select: { seq: true },
      }),
      prisma.realtimeEvent.findFirst({
        where: { projectId },
        orderBy: { seq: 'desc' },
        select: { seq: true },
      }),
    ]);

    const latestSeq = latestEvent ? latestEvent.seq : 0;
    const earliestSeq = earliestEvent ? earliestEvent.seq : null;

    // Case 1: Empty event history
    if (earliestSeq === null || latestSeq === 0) {
      return {
        projectId,
        events: [],
        requiresFullSync: false,
        latestSeq: 0,
        hasMore: false,
      };
    }

    // Case 2: Cursor at or beyond latest retained sequence (caught up or future cursor)
    if (sinceSeq >= latestSeq) {
      return {
        projectId,
        events: [],
        requiresFullSync: false,
        latestSeq,
        hasMore: false,
      };
    }

    // Case 3: Cursor predates retained history:
    // Client needs sinceSeq + 1, but earliest retained sequence is higher than sinceSeq + 1.
    // This proves intermediate events between sinceSeq and earliestSeq were pruned.
    if (sinceSeq + 1 < earliestSeq) {
      return {
        projectId,
        events: [],
        requiresFullSync: true,
        latestSeq,
        hasMore: false,
      };
    }

    // Case 4: Gap is larger than MAX_SYNC_LIMIT
    if (latestSeq - sinceSeq > MAX_SYNC_LIMIT) {
      return {
        projectId,
        events: [],
        requiresFullSync: true,
        latestSeq,
        hasMore: false,
      };
    }

    // Fetch contiguous slice
    const events = await prisma.realtimeEvent.findMany({
      where: {
        projectId,
        seq: { gt: sinceSeq },
      },
      orderBy: { seq: 'asc' },
      take: MAX_SYNC_LIMIT,
    });

    // Case 5: Verify contiguous history (guards against concurrent pruning during sync)
    if (events.length > 0) {
      // First event must be sinceSeq + 1
      if (events[0].seq !== sinceSeq + 1) {
        return {
          projectId,
          events: [],
          requiresFullSync: true,
          latestSeq,
          hasMore: false,
        };
      }

      // Check for internal sequence gaps
      for (let i = 1; i < events.length; i++) {
        if (events[i].seq !== events[i - 1].seq + 1) {
          return {
            projectId,
            events: [],
            requiresFullSync: true,
            latestSeq,
            hasMore: false,
          };
        }
      }
    }

    const formattedEvents: RealtimeBroadcastEvent[] = events.map((e) => ({
      eventId: e.eventId,
      projectId: e.projectId,
      seq: e.seq,
      eventType: e.eventType,
      payload: e.payload,
      timestamp: e.createdAt.toISOString(),
    }));

    return {
      projectId,
      events: formattedEvents,
      requiresFullSync: false,
      latestSeq,
      hasMore: events.length === MAX_SYNC_LIMIT,
    };
  }

  /**
   * Prunes historical events exceeding retention bounds (default: 1,000 per project).
   */
  async pruneHistoricalEvents(projectId: string, retainCount: number = 1000): Promise<number> {
    const totalCount = await prisma.realtimeEvent.count({ where: { projectId } });
    if (totalCount <= retainCount) return 0;

    const cutoffEvent = await prisma.realtimeEvent.findFirst({
      where: { projectId },
      orderBy: { seq: 'desc' },
      skip: retainCount - 1,
      select: { seq: true },
    });

    if (!cutoffEvent) return 0;

    const deleteResult = await prisma.realtimeEvent.deleteMany({
      where: {
        projectId,
        seq: { lt: cutoffEvent.seq },
      },
    });

    return deleteResult.count;
  }

  /**
   * Graceful shutdown of Socket.IO server and outbox workers.
   */
  async close(): Promise<void> {
    if (this.staleSweepTimer) {
      clearInterval(this.staleSweepTimer);
      this.staleSweepTimer = null;
    }

    if (this.outboxRelayTimer) {
      clearInterval(this.outboxRelayTimer);
      this.outboxRelayTimer = null;
    }

    presenceService.clear();
    this.socketRateLimits.clear();
    this.userSockets.clear();

    if (this.io) {
      logger.info('[Realtime] Closing Socket.IO server...');
      await new Promise<void>((resolve) => {
        this.io!.close(() => resolve());
      });
      this.io = null;
      logger.info('[Realtime] Socket.IO server closed cleanly.');
    }
  }
}

export const realtimeService = new RealtimeService();