import { Request, Response, NextFunction } from 'express';
import { projectRepository } from '../repositories/project.repository';

export class ProjectController {
  /**
   * Transfers ownership of a project workspace to an existing member.
   * Single ACID PostgreSQL transaction updating ownerId and elevating target to Supervisor.
   */
  async transferOwnership(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { newOwnerId } = req.body;
      const projectId = req.project!.id;
      const currentUserId = req.user!.id;
      const isGlobalAdmin = req.user!.globalRole === 'ADMIN';

      if (!newOwnerId || typeof newOwnerId !== 'string') {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Target newOwnerId is required.',
          code: 'MISSING_NEW_OWNER_ID',
        });
        return;
      }

      const updatedProject = await projectRepository.transferOwnershipSafe(
        projectId,
        currentUserId,
        newOwnerId,
        isGlobalAdmin
      );

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Project ownership transferred successfully.',
        project: {
          id: updatedProject.id,
          ownerId: updatedProject.ownerId,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const projectController = new ProjectController();
