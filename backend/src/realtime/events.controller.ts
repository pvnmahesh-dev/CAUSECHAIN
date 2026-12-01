import { Request, Response, NextFunction } from 'express';
import { realtimeService } from './realtime.service';
import { InvalidParameterError } from '../errors/validation.errors';

export class EventsController {
  /**
   * GET /api/projects/:projectId/events?sinceSeq=X
   * Retrieves missed real-time events for incremental synchronization.
   */
  async sync(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const rawSinceSeq = req.query.sinceSeq;

      let sinceSeq = 0;
      if (rawSinceSeq !== undefined) {
        const parsed = parseInt(String(rawSinceSeq), 10);
        if (isNaN(parsed) || parsed < 0) {
          throw new InvalidParameterError('sinceSeq', "Query parameter 'sinceSeq' must be a non-negative integer.");
        }
        sinceSeq = parsed;
      }

      const syncResult = await realtimeService.syncEvents(projectId, sinceSeq);

      res.status(200).json({
        status: 'success',
        data: syncResult,
      });
    } catch (err) {
      next(err);
    }
  }
}

export const eventsController = new EventsController();
