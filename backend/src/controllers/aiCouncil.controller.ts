import { Request, Response, NextFunction } from 'express';
import { aiAgentRunRepository } from '../repositories/mongo/aiAgentRun.repository';
import councilOrchestrator, { isProductionRuntime } from '../services/gemini/orchestrator.service';
import { MockModeForbiddenError } from '../services/gemini/geminiErrors';
import { CouncilSseEvent } from '../services/gemini/geminiTypes';
import { realtimeService } from '../realtime/realtime.service';
import { REALTIME_EVENT_TYPES } from '../realtime/realtime.types';
import { config, isStagingMongoDeferred } from '../config/env';

export function isMockQueryAttempt(mockParam: unknown): boolean {
  if (mockParam === true) return true;
  if (typeof mockParam === 'string') {
    const normalized = mockParam.trim().toLowerCase();
    return normalized === 'true' || normalized === '1';
  }
  if (Array.isArray(mockParam)) {
    return mockParam.some((v) => isMockQueryAttempt(v));
  }
  return false;
}

export class AiCouncilController {
  /**
   * Stream or execute multi-agent AI Council deliberation.
   * Supports real-time Server-Sent Events (SSE) streaming or standard JSON response.
   */
  async deliberate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project?.id || (req.params.projectId as string);
      const decisionId = req.params.decisionId as string;
      const user = req.user!;
      const userRole = req.project?.memberRole || user.globalRole || 'Contributor';

      const wantsSse = req.headers.accept?.includes('text/event-stream') || req.query.stream === 'true';
      const rawMockParam = req.query.mock;
      const forceMock = rawMockParam === 'true';

      if (isMockQueryAttempt(rawMockParam) && isProductionRuntime()) {
        next(new MockModeForbiddenError());
        return;
      }

      if (wantsSse) {
        // SSE Setup
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();

        let clientConnected = true;
        let isDeliberating = true;
        req.on('close', () => {
          clientConnected = false;
          if (isDeliberating) {
            realtimeService.recordAndBroadcast(projectId, REALTIME_EVENT_TYPES.AI_CANCELLED, {
              decisionId,
              reason: 'Client stream disconnected.',
            }).catch(() => {});
          }
        });

        const sendEvent = (event: CouncilSseEvent) => {
          // Real-time collaborative broadcast via Socket.IO
          realtimeService.publishAiCouncilEvent(projectId, event).catch(() => {});

          if (!clientConnected || res.writableEnded) return;
          res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
        };

        try {
          await councilOrchestrator.deliberate({
            projectId,
            decisionId,
            userId: user.id,
            userRole,
            onEvent: sendEvent,
            forceMock,
          });
          isDeliberating = false;

          if (clientConnected && !res.writableEnded) {
            res.end();
          }
        } catch (err: any) {
          isDeliberating = false;
          if (clientConnected && !res.writableEnded) {
            sendEvent({
              type: 'error',
              data: { message: err.message || 'Deliberation encountered an internal error.' },
            });
            res.end();
          }
        }
      } else {
        // Synchronous JSON response with collaborative broadcast
        const report = await councilOrchestrator.deliberate({
          projectId,
          decisionId,
          userId: user.id,
          userRole,
          forceMock,
          onEvent: (event: CouncilSseEvent) => {
            realtimeService.publishAiCouncilEvent(projectId, event).catch(() => {});
          },
        });

        res.status(200).json({
          success: true,
          data: report,
        });
      }
    } catch (err) {
      next(err);
    }
  }

  /**
   * List previous council runs for a decision.
   */
  async listRunsForDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (isStagingMongoDeferred(config)) {
        res.status(503).json({
          status: 'degraded',
          statusCode: 503,
          code: 'FEATURE_DEFERRED_STAGING',
          message:
            'AI Council deliberation run dossiers require MongoDB, which is deferred in the Option C staging profile.',
          remediation:
            'Deploy MongoDB Atlas M0 and configure MONGODB_URI to enable dossier persistence.',
        });
        return;
      }

      const projectId = req.project?.id || (req.params.projectId as string);
      const decisionId = req.params.decisionId as string;

      const result = await aiAgentRunRepository.findMany({
        projectId,
        decisionId,
        limit: 20,
      });

      res.status(200).json({
        success: true,
        data: result.runs.map((r: any) => ({
          sessionId: r.session_id,
          decisionId: r.decision_id,
          projectId: r.project_id,
          status: r.deliberation_status,
          tokensConsumed: r.total_tokens_consumed,
          executionMs: r.total_execution_ms,
          agentsParticipated: r.agents_participated,
          synthesisSummary: r.synthesis_summary,
          integrityHash: r.integrity_hash,
          createdAt: r.created_at,
          report: r.raw_report || null,
        })),
        total: result.total,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieve full dossier for a specific council session.
   * Enforces strict project boundary isolation (returns 404 if session belongs to another project).
   */
  async getRunDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (isStagingMongoDeferred(config)) {
        res.status(503).json({
          status: 'degraded',
          statusCode: 503,
          code: 'FEATURE_DEFERRED_STAGING',
          message:
            'AI Council deliberation run dossiers require MongoDB, which is deferred in the Option C staging profile.',
          remediation:
            'Deploy MongoDB Atlas M0 and configure MONGODB_URI to enable dossier persistence.',
        });
        return;
      }

      const projectId = req.project?.id || (req.params.projectId as string);
      const sessionId = req.params.sessionId as string;

      const run = await aiAgentRunRepository.findBySessionId(sessionId);
      if (!run || run.project_id !== projectId) {
        res.status(404).json({
          success: false,
          error: {
            code: 'COUNCIL_RUN_NOT_FOUND',
            message: 'Deliberation session not found within the authorized project.',
          },
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          sessionId: run.session_id,
          decisionId: run.decision_id,
          projectId: run.project_id,
          status: run.deliberation_status,
          tokensConsumed: run.total_tokens_consumed,
          executionMs: run.total_execution_ms,
          agentsParticipated: run.agents_participated,
          findings: run.findings,
          synthesisSummary: run.synthesis_summary,
          integrityHash: run.integrity_hash,
          report: run.raw_report || null,
          createdAt: run.created_at,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const aiCouncilController = new AiCouncilController();
export default aiCouncilController;
