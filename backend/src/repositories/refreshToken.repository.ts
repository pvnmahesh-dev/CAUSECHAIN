import crypto from 'crypto';
import { RefreshToken, Prisma } from '../lib/prisma';
import prisma from '../config/database';
import {
  generateRefreshTokenPair,
  calculateSlidingExpiry,
  isAbsoluteCeilingExceeded,
} from '../utils/refreshToken.util';

export interface CreateRefreshTokenInput {
  tokenHash: string;
  userId: string;
  familyId?: string;
  expiresAt?: Date;
  replacedBy?: string | null;
  revoked?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export type RotationStatus =
  | 'ROTATED'
  | 'REUSE_DETECTED'
  | 'EXPIRED'
  | 'NOT_FOUND'
  | 'SESSION_MAX_CEILING_REACHED';

export interface RotationResult {
  status: RotationStatus;
  childToken?: RefreshToken;
  rawToken?: string;
  familyId?: string;
  userId?: string;
  authTime?: number;
}

export interface RotateTokenOptions {
  now?: Date;
  customChildHash?: string;
  customChildRaw?: string;
  simulatedChildInsertFailure?: boolean;
}

export class RefreshTokenRepository {
  /**
   * Persists a new refresh token record.
   * Auto-generates a new family_id if omitted (representing a root session token).
   */
  async create(data: CreateRefreshTokenInput, tx?: Prisma.TransactionClient): Promise<RefreshToken> {
    const client = tx || prisma;
    const now = data.createdAt || new Date();

    return client.refreshToken.create({
      data: {
        tokenHash: data.tokenHash,
        userId: data.userId,
        familyId: data.familyId || crypto.randomUUID(),
        expiresAt: data.expiresAt || calculateSlidingExpiry(now),
        replacedBy: data.replacedBy || null,
        revoked: data.revoked ?? false,
        createdAt: now,
        updatedAt: data.updatedAt || now,
      },
    });
  }

  /**
   * Finds an active or historical refresh token by its SHA-256 digest.
   */
  async findByHash(tokenHash: string, tx?: Prisma.TransactionClient): Promise<RefreshToken | null> {
    const client = tx || prisma;
    return client.refreshToken.findUnique({
      where: { tokenHash },
    });
  }

  /**
   * Finds a refresh token record by UUID primary key.
   */
  async findById(id: string, tx?: Prisma.TransactionClient): Promise<RefreshToken | null> {
    const client = tx || prisma;
    return client.refreshToken.findUnique({
      where: { id },
    });
  }

  /**
   * Retrieves the full chronological lineage of tokens belonging to a session family.
   */
  async findByFamilyId(familyId: string, tx?: Prisma.TransactionClient): Promise<RefreshToken[]> {
    const client = tx || prisma;
    return client.refreshToken.findMany({
      where: { familyId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async rotateToken(
    incomingTokenHash: string,
    options?: RotateTokenOptions
  ): Promise<RotationResult> {
    return this.rotateTokenAtomic(incomingTokenHash, options);
  }

  /**
   * Executes atomic Compare-And-Swap (CAS) token rotation inside a SINGLE PostgreSQL ACID transaction.
   *
   * Transaction Workflow:
   * 1. Atomically marks old token revoked = true, replaced_by = newChildId WHERE token_hash = incomingHash AND revoked = false AND expires_at > now.
   *    PostgreSQL row-level lock serializes concurrent callers; only the winner receives rowCount === 1.
   * 2. If rowCount === 1 (Winner):
   *    - Inspects family root token creation timestamp.
   *    - If absolute session ceiling (30 days) is exceeded, revokes the entire family and returns SESSION_MAX_CEILING_REACHED.
   *    - Inserts child token with sliding 7-day expiration.
   *    - Commits transaction and returns { status: 'ROTATED', childToken, rawToken }.
   * 3. If rowCount === 0 (Contender or Replay Attack):
   *    - Inspects existing token record.
   *    - If token exists and revoked === true: Confirmed replay attack!
   *      Immediately revokes the ENTIRE token family and returns { status: 'REUSE_DETECTED' }.
   *    - If token exists and expired: returns { status: 'EXPIRED' }.
   *    - Otherwise returns { status: 'NOT_FOUND' }.
   * 4. Failure Atomicity Guarantee:
   *    If any exception occurs during child creation (or simulated failure), the transaction rolls back completely.
   *    The old token remains revoked = false in PostgreSQL, preserving client retry capability without false reuse alerts.
   */
  async rotateTokenAtomic(
    incomingTokenHash: string,
    options?: RotateTokenOptions
  ): Promise<RotationResult> {
    const now = options?.now || new Date();

    return await prisma.$transaction(
      async (tx) => {
        // Prepare replacement child token pair
        const childPair =
          options?.customChildRaw && options?.customChildHash
            ? { rawToken: options.customChildRaw, tokenHash: options.customChildHash }
            : generateRefreshTokenPair();

        const newChildId = crypto.randomUUID();
        const newExpiresAt = calculateSlidingExpiry(now);

        // Step 1: Atomic CAS conditional update with row-level locking
        const updatedRows = await tx.$queryRaw<
          Array<{
            id: string;
            family_id: string;
            user_id: string;
            created_at: Date;
          }>
        >`
          UPDATE refresh_tokens
          SET revoked = true,
              replaced_by = ${newChildId}::uuid,
              updated_at = ${now}
          WHERE token_hash = ${incomingTokenHash}
            AND revoked = false
            AND expires_at > ${now}
          RETURNING id, family_id, user_id, created_at;
        `;

        // -------------------------------------------------------------------
        // CASE A: CAS Succeeded (rowCount === 1)
        // -------------------------------------------------------------------
        if (updatedRows.length === 1) {
          const winner = updatedRows[0];
          const familyId = winner.family_id;
          const userId = winner.user_id;

          // Step 2: Absolute session ceiling verification (30 days from initial family root)
          const rootRows = await tx.$queryRaw<Array<{ created_at: Date }>>`
            SELECT created_at FROM refresh_tokens
            WHERE family_id = ${familyId}::uuid
            ORDER BY created_at ASC
            LIMIT 1;
          `;

          const rootCreatedAt = rootRows.length > 0 ? rootRows[0].created_at : winner.created_at;
          if (isAbsoluteCeilingExceeded(rootCreatedAt, now)) {
            // Absolute session ceiling reached: revoke entire token family
            await tx.$executeRaw`
              UPDATE refresh_tokens
              SET revoked = true, updated_at = ${now}
              WHERE family_id = ${familyId}::uuid;
            `;
            return {
              status: 'SESSION_MAX_CEILING_REACHED',
              familyId,
              userId,
            };
          }

          // Test hook: verify rollback safety upon child insertion failure
          if (options?.simulatedChildInsertFailure) {
            throw new Error('SIMULATED_CHILD_INSERT_FAILURE');
          }

          // Step 3: Insert child token inside the same transaction
          const childToken = await tx.refreshToken.create({
            data: {
              id: newChildId,
              tokenHash: childPair.tokenHash,
              userId,
              familyId,
              expiresAt: newExpiresAt,
              createdAt: now,
              updatedAt: now,
              revoked: false,
            },
          });

          return {
            status: 'ROTATED',
            childToken,
            rawToken: childPair.rawToken,
            familyId,
            userId,
            authTime: Math.floor(rootCreatedAt.getTime() / 1000),
          };
        }

        // -------------------------------------------------------------------
        // CASE B: CAS Failed (rowCount === 0)
        // -------------------------------------------------------------------
        const existing = await tx.refreshToken.findUnique({
          where: { tokenHash: incomingTokenHash },
        });

        if (!existing) {
          return { status: 'NOT_FOUND' };
        }

        if (existing.revoked) {
          // REPLAY ATTACK CONFIRMED!
          // Revoke the entire family immediately across all devices
          await tx.$executeRaw`
            UPDATE refresh_tokens
            SET revoked = true, updated_at = ${now}
            WHERE family_id = ${existing.familyId}::uuid;
          `;
          return {
            status: 'REUSE_DETECTED',
            familyId: existing.familyId,
            userId: existing.userId,
          };
        }

        if (existing.expiresAt <= now) {
          return {
            status: 'EXPIRED',
            familyId: existing.familyId,
            userId: existing.userId,
          };
        }

        return { status: 'NOT_FOUND' };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 10000,
        timeout: 15000,
      }
    );
  }

  /**
   * Revokes an individual refresh token by its SHA-256 hash (Single Session Logout).
   */
  async revokeToken(tokenHash: string, tx?: Prisma.TransactionClient): Promise<boolean> {
    const client = tx || prisma;
    try {
      const result = await client.refreshToken.update({
        where: { tokenHash },
        data: { revoked: true },
      });
      return result.revoked;
    } catch {
      return false;
    }
  }

  /**
   * Revokes all refresh tokens belonging to a family (Security Incident / Replay Containment).
   * Returns the count of affected tokens.
   */
  async revokeFamily(familyId: string, tx?: Prisma.TransactionClient): Promise<number> {
    const client = tx || prisma;
    const result = await client.refreshToken.updateMany({
      where: { familyId },
      data: { revoked: true },
    });
    return result.count;
  }

  /**
   * Revokes all active refresh tokens for a user across all devices (Logout-All / Password Change).
   * Returns the count of affected tokens.
   */
  async revokeAllUserTokens(userId: string, tx?: Prisma.TransactionClient): Promise<number> {
    const client = tx || prisma;
    const result = await client.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
    return result.count;
  }
}

export const refreshTokenRepository = new RefreshTokenRepository();
