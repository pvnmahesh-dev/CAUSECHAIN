import { CollaboratorPresence, PublicCollaboratorPresence } from './realtime.types';
import { logger } from '../utils/logger';

/**
 * Sanitizes collaborator presence for public room broadcast.
 * Strictly eliminates email addresses, private contact identifiers, and internal socket IDs.
 */
export function toPublicCollaborator(pres: CollaboratorPresence): PublicCollaboratorPresence {
  return {
    userId: pres.userId,
    name: pres.name,
    roleTitle: pres.roleTitle,
    currentActivity: pres.currentActivity,
    joinedAt: pres.joinedAt,
    lastActiveAt: pres.lastActiveAt,
  };
}

/**
 * Sanitizes activity descriptions to prevent accidental leakage of sensitive tokens,
 * passwords, or raw email addresses.
 */
function sanitizeActivity(raw: string): string {
  if (!raw) return 'Active';
  return raw
    .replace(/[\w.-]+@[\w.-]+\.\w+/g, '[REDACTED_EMAIL]')
    .replace(/(AIza|Bearer|token|secret|password|sig)[\w.-]*/gi, '[REDACTED]')
    .trim()
    .slice(0, 128);
}

/**
 * Ephemeral In-Memory Presence Registry
 * Tracks connected collaborator sockets per project workspace.
 */
export class PresenceService {
  // Map<projectId, Map<socketId, CollaboratorPresence>>
  private projectPresences: Map<string, Map<string, CollaboratorPresence>> = new Map();

  /**
   * Registers a socket's presence in a project room.
   */
  addPresence(
    projectId: string,
    socketId: string,
    user: { id: string; name: string; email: string },
    roleTitle: string = 'Contributor',
    initialActivity?: string
  ): { collaborator: PublicCollaboratorPresence; isFirstSocketForUser: boolean } {
    if (!this.projectPresences.has(projectId)) {
      this.projectPresences.set(projectId, new Map());
    }

    const roomMap = this.projectPresences.get(projectId)!;

    // Check if user already has an active socket in this project (multi-device/tab support)
    let isFirstSocketForUser = true;
    for (const existing of roomMap.values()) {
      if (existing.userId === user.id) {
        isFirstSocketForUser = false;
        break;
      }
    }

    const now = Date.now();
    const collaborator: CollaboratorPresence = {
      socketId,
      userId: user.id,
      name: user.name,
      email: user.email,
      roleTitle,
      currentActivity: sanitizeActivity(initialActivity || 'Viewing Project'),
      joinedAt: now,
      lastActiveAt: now,
    };

    roomMap.set(socketId, collaborator);
    return { collaborator: toPublicCollaborator(collaborator), isFirstSocketForUser };
  }

  /**
   * Updates a collaborator's current activity state (e.g. "Editing DEC-104", "Running AI Council").
   * Strips any emails, tokens, or sensitive context.
   */
  updateActivity(
    projectId: string,
    socketId: string,
    activity: string
  ): PublicCollaboratorPresence | null {
    const roomMap = this.projectPresences.get(projectId);
    if (!roomMap) return null;

    const existing = roomMap.get(socketId);
    if (!existing) return null;

    existing.currentActivity = sanitizeActivity(activity);
    existing.lastActiveAt = Date.now();
    return toPublicCollaborator(existing);
  }

  /**
   * Refreshes heartbeat for presence expiration prevention.
   */
  touchHeartbeat(projectId: string, socketId: string): boolean {
    const roomMap = this.projectPresences.get(projectId);
    if (!roomMap) return false;

    const existing = roomMap.get(socketId);
    if (!existing) return false;

    existing.lastActiveAt = Date.now();
    return true;
  }

  /**
   * Removes a specific socket from a project room.
   */
  removePresence(
    projectId: string,
    socketId: string
  ): { wasLastSocketForUser: boolean; removedUser?: CollaboratorPresence } {
    const roomMap = this.projectPresences.get(projectId);
    if (!roomMap) return { wasLastSocketForUser: false };

    const target = roomMap.get(socketId);
    if (!target) return { wasLastSocketForUser: false };

    roomMap.delete(socketId);
    if (roomMap.size === 0) {
      this.projectPresences.delete(projectId);
    }

    // Check if user has any remaining active sockets in this room (multi-device/tab protection)
    let wasLastSocketForUser = true;
    if (roomMap.size > 0) {
      for (const remaining of roomMap.values()) {
        if (remaining.userId === target.userId) {
          wasLastSocketForUser = false;
          break;
        }
      }
    }

    return { wasLastSocketForUser, removedUser: target };
  }

  /**
   * Removes a disconnected socket from all project rooms it belonged to.
   */
  removeSocketFromAll(
    socketId: string
  ): Array<{ projectId: string; wasLastSocketForUser: boolean; removedUser: CollaboratorPresence }> {
    const results: Array<{ projectId: string; wasLastSocketForUser: boolean; removedUser: CollaboratorPresence }> = [];

    for (const [projectId, roomMap] of this.projectPresences.entries()) {
      if (roomMap.has(socketId)) {
        const { wasLastSocketForUser, removedUser } = this.removePresence(projectId, socketId);
        if (removedUser) {
          results.push({ projectId, wasLastSocketForUser, removedUser });
        }
      }
    }

    return results;
  }

  /**
   * Returns list of unique active collaborators for a project.
   * Strictly returns PublicCollaboratorPresence (zero email leakage) and deduplicates across devices.
   */
  getProjectCollaborators(projectId: string): PublicCollaboratorPresence[] {
    const roomMap = this.projectPresences.get(projectId);
    if (!roomMap) return [];

    // Deduplicate by userId, keeping the most recently active record
    const userMap = new Map<string, CollaboratorPresence>();
    for (const pres of roomMap.values()) {
      const existing = userMap.get(pres.userId);
      if (!existing || pres.lastActiveAt > existing.lastActiveAt) {
        userMap.set(pres.userId, pres);
      }
    }

    return Array.from(userMap.values()).map(toPublicCollaborator);
  }

  /**
   * Sweeps stale presences that haven't sent a heartbeat within maxAgeMs (default: 60s).
   */
  sweepStale(maxAgeMs: number = 60000): Array<{ projectId: string; socketId: string; userId: string }> {
    const now = Date.now();
    const expired: Array<{ projectId: string; socketId: string; userId: string }> = [];

    for (const [projectId, roomMap] of this.projectPresences.entries()) {
      for (const [socketId, pres] of roomMap.entries()) {
        if (now - pres.lastActiveAt > maxAgeMs) {
          expired.push({ projectId, socketId, userId: pres.userId });
          roomMap.delete(socketId);
        }
      }
      if (roomMap.size === 0) {
        this.projectPresences.delete(projectId);
      }
    }

    if (expired.length > 0) {
      logger.info(`[Realtime:Presence] Swept ${expired.length} stale presences.`);
    }

    return expired;
  }

  /**
   * Clears all in-memory presences (useful for tests and shutdown).
   */
  clear(): void {
    this.projectPresences.clear();
  }
}

export const presenceService = new PresenceService();
