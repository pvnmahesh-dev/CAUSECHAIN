import { Socket } from 'socket.io';
import { ExtendedError } from 'socket.io/dist/namespace';
import {
  verifyAccessToken,
  TokenExpiredError as JwtExpiredError,
} from '../utils/jwt';
import { UserRepository, userRepository as defaultUserRepo } from '../repositories/user.repository';
import { AuthenticatedSocketUser } from './realtime.types';
import { logger } from '../utils/logger';

export interface SocketAuthOptions {
  userRepository?: UserRepository;
}

/**
 * Extracts bearer token from handshake auth, headers, or query.
 */
export function extractHandshakeToken(socket: Socket): string | null {
  // 1. Check handshake.auth (standard Socket.IO client approach)
  if (socket.handshake.auth?.token && typeof socket.handshake.auth.token === 'string') {
    const raw = socket.handshake.auth.token.trim();
    if (raw.toLowerCase().startsWith('bearer ')) {
      return raw.substring(7).trim();
    }
    return raw;
  }

  // 2. Check authorization header
  const authHeader = socket.handshake.headers.authorization;
  if (authHeader && typeof authHeader === 'string') {
    const parts = authHeader.trim().split(/\s+/);
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer' && parts[1].trim()) {
      return parts[1].trim();
    }
  }

  // 3. Fallback to cookie access_token if present
  const cookieHeader = socket.handshake.headers.cookie;
  if (cookieHeader && typeof cookieHeader === 'string') {
    const cookies = cookieHeader.split(';').map((c) => c.trim());
    for (const c of cookies) {
      if (c.startsWith('access_token=')) {
        return decodeURIComponent(c.substring('access_token='.length).trim());
      }
    }
  }

  return null;
}

/**
 * Socket.IO Handshake Authentication Middleware.
 * Enforces authoritative database user active verification and strict token parsing.
 */
export function createSocketAuthMiddleware(options: SocketAuthOptions = {}) {
  const userRepo = options.userRepository || defaultUserRepo;

  return async (socket: Socket, next: (err?: ExtendedError) => void) => {
    try {
      const token = extractHandshakeToken(socket);

      if (!token) {
        const err = new Error('AUTHENTICATION_REQUIRED: Missing access token in handshake.');
        (err as any).data = { code: 'AUTHENTICATION_REQUIRED' };
        return next(err);
      }

      let claims: any;
      try {
        claims = verifyAccessToken(token);
      } catch (jwtErr: any) {
        if (jwtErr instanceof JwtExpiredError) {
          const err = new Error('EXPIRED_TOKEN: Access token has expired.');
          (err as any).data = { code: 'EXPIRED_TOKEN' };
          return next(err);
        }
        const err = new Error('INVALID_TOKEN: Access token verification failed.');
        (err as any).data = { code: 'INVALID_TOKEN' };
        return next(err);
      }

      // Authoritative database check: Verify user existence and active status
      const user = await userRepo.findById(claims.sub);
      if (!user) {
        const err = new Error('USER_NOT_FOUND: Subject account does not exist.');
        (err as any).data = { code: 'USER_NOT_FOUND' };
        return next(err);
      }

      if (!user.isActive) {
        const err = new Error('USER_INACTIVE: Account has been deactivated.');
        (err as any).data = { code: 'USER_INACTIVE' };
        return next(err);
      }

      const authenticatedUser: AuthenticatedSocketUser = {
        id: user.id,
        email: user.email,
        name: user.name,
        globalRole: user.role,
        authTime: claims.auth_time,
      };

      // Bind verified context to socket data
      socket.data.user = authenticatedUser;
      socket.data.projectRooms = new Set<string>();
      socket.data.tokenExpiresAt = (claims.exp || 0) * 1000;

      logger.info(`[Realtime:Auth] Socket authenticated: ${socket.id} (User: ${user.id}, Email: ${user.email})`);
      next();
    } catch (err: any) {
      logger.error(`[Realtime:Auth] Handshake error: ${err.message}`);
      const fallbackErr = new Error('AUTHENTICATION_FAILED');
      (fallbackErr as any).data = { code: 'AUTHENTICATION_FAILED' };
      next(fallbackErr);
    }
  };
}
