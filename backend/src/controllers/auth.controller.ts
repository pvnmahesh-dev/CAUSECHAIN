import { Request, Response, NextFunction } from 'express';
import { Prisma, UserRole } from '@prisma/client';
import prisma from '../config/database';
import { config } from '../config/env';
import { hashPassword, verifyPassword, validatePasswordPolicy } from '../utils/password';
import { signAccessToken } from '../utils/jwt';
import {
  generateRefreshTokenPair,
  hashRefreshToken,
  REFRESH_TOKEN_CONFIG,
} from '../utils/refreshToken.util';
import { refreshTokenRepository } from '../repositories/refreshToken.repository';
import { loginRateLimiter } from '../middleware/rateLimiter';
import {
  AuthenticationRequiredError,
  InvalidTokenError,
  ExpiredTokenError,
  UserInactiveError,
} from '../errors/auth.errors';

export const REFRESH_COOKIE_NAME = 'refreshToken';

export function getRefreshCookieOptions(nodeEnv: string = config.nodeEnv) {
  const isProduction = nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict' as const,
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_CONFIG.SLIDING_EXPIRY_MS,
  };
}

export function getClearCookieOptions(nodeEnv: string = config.nodeEnv) {
  const isProduction = nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict' as const,
    path: '/api/auth',
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthController {
  /**
   * Registers a new user account with NIST SP 800-63B password validation.
   */
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password, name } = req.body;

      if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Valid email address is required.',
          code: 'INVALID_EMAIL',
        });
        return;
      }

      if (!name || typeof name !== 'string' || name.trim() === '') {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'User name is required.',
          code: 'INVALID_NAME',
        });
        return;
      }

      // Password Policy & Unicode NFC Normalization
      if (!password || typeof password !== 'string') {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Password must be a string.',
          code: 'INVALID_PASSWORD',
        });
        return;
      }

      const normalizedPassword = password.normalize('NFC');
      const passwordValidation = validatePasswordPolicy(normalizedPassword);
      if (!passwordValidation.isValid) {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: passwordValidation.error || 'Password does not meet NIST policy requirements.',
          code: 'WEAK_PASSWORD',
        });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();

      // Check existing email to prevent duplicate race conditions
      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingUser) {
        res.status(409).json({
          status: 'error',
          statusCode: 409,
          message: 'An account with this email address already exists.',
          code: 'EMAIL_ALREADY_EXISTS',
        });
        return;
      }

      // Hash password with Argon2id
      const passwordHash = await hashPassword(normalizedPassword);

      // Create User in PostgreSQL
      let user;
      try {
        user = await prisma.user.create({
          data: {
            email: normalizedEmail,
            name: name.trim(),
            passwordHash,
            role: UserRole.ARCHITECT,
            isActive: true,
          },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
        });
      } catch (err: any) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          res.status(409).json({
            status: 'error',
            statusCode: 409,
            message: 'An account with this email address already exists.',
            code: 'EMAIL_ALREADY_EXISTS',
          });
          return;
        }
        throw err;
      }

      // Mint initial access token
      const accessToken = signAccessToken({
        sub: user.id,
        email: user.email,
        name: user.name,
        globalRole: user.role,
      });

      // Generate root refresh token pair
      const { rawToken, tokenHash } = generateRefreshTokenPair();
      await refreshTokenRepository.create({
        tokenHash,
        userId: user.id,
      });

      // Set HttpOnly refresh token cookie
      res.cookie(REFRESH_COOKIE_NAME, rawToken, getRefreshCookieOptions());

      res.status(201).json({
        status: 'success',
        statusCode: 201,
        message: 'User registered successfully.',
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          globalRole: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Authenticates user credentials and issues access token + HttpOnly refresh cookie.
   */
  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = req.body;

      if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Email and password are required.',
          code: 'MISSING_CREDENTIALS',
        });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const normalizedPassword = password.normalize('NFC');

      const user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      // Constant-time defense against user enumeration: run dummy Argon2id verify if user not found
      if (!user) {
        await verifyPassword(
          '$argon2id$v=19$m=65536,t=3,p=4$dummySaltString123$dummyHashOutputValue456',
          normalizedPassword
        );
        res.status(401).json({
          status: 'error',
          statusCode: 401,
          message: 'Invalid email or password.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      // Check account active status
      if (!user.isActive) {
        res.status(401).json({
          status: 'error',
          statusCode: 401,
          message: 'User account is deactivated.',
          code: 'USER_INACTIVE',
        });
        return;
      }

      // Verify Argon2id password digest
      const isValid = await verifyPassword(user.passwordHash, normalizedPassword);
      if (!isValid) {
        res.status(401).json({
          status: 'error',
          statusCode: 401,
          message: 'Invalid email or password.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      // Reset login rate limiter on successful authentication
      loginRateLimiter.reset(req);

      // Issue access token (15m lifetime)
      const accessToken = signAccessToken({
        sub: user.id,
        email: user.email,
        name: user.name,
        globalRole: user.role,
      });

      // Generate root refresh token for new session family
      const { rawToken, tokenHash } = generateRefreshTokenPair();
      await refreshTokenRepository.create({
        tokenHash,
        userId: user.id,
      });

      // Issue HttpOnly refresh token cookie
      res.cookie(REFRESH_COOKIE_NAME, rawToken, getRefreshCookieOptions());

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Login successful.',
        accessToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          globalRole: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Rotates refresh token via atomic CAS and returns fresh access token + rotated cookie.
   */
  async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];

      if (!rawToken || typeof rawToken !== 'string' || rawToken.trim() === '') {
        throw new AuthenticationRequiredError('Refresh token cookie missing.');
      }

      const tokenHash = hashRefreshToken(rawToken.trim());
      const rotationResult = await refreshTokenRepository.rotateToken(tokenHash);

      switch (rotationResult.status) {
        case 'ROTATED': {
          const user = await prisma.user.findUnique({
            where: { id: rotationResult.userId },
          });

          if (!user || !user.isActive) {
            // Revoke family if user was deactivated mid-session
            if (rotationResult.familyId) {
              await refreshTokenRepository.revokeFamily(rotationResult.familyId);
            }
            res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
            throw new UserInactiveError();
          }

          // Mint fresh access token
          const accessToken = signAccessToken({
            sub: user.id,
            email: user.email,
            name: user.name,
            globalRole: user.role,
          });

          // Set rotated child refresh token in HttpOnly cookie
          res.cookie(REFRESH_COOKIE_NAME, rotationResult.rawToken!, getRefreshCookieOptions());

          res.status(200).json({
            status: 'success',
            statusCode: 200,
            accessToken,
            user: {
              id: user.id,
              email: user.email,
              name: user.name,
              globalRole: user.role,
            },
          });
          return;
        }

        case 'REUSE_DETECTED': {
          // Replay detected: family was already revoked by rotateToken
          res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
          res.status(401).json({
            status: 'error',
            statusCode: 401,
            message:
              'Security alert: refresh token reuse detected. All sessions in this family have been terminated.',
            code: 'TOKEN_REUSE_DETECTED',
          });
          return;
        }

        case 'EXPIRED': {
          res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
          throw new ExpiredTokenError('Refresh token has expired. Please log in again.');
        }

        case 'SESSION_MAX_CEILING_REACHED': {
          res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
          res.status(401).json({
            status: 'error',
            statusCode: 401,
            message: 'Maximum session duration (30 days) reached. Please log in again.',
            code: 'SESSION_MAX_CEILING_REACHED',
          });
          return;
        }

        case 'NOT_FOUND':
        default: {
          res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
          throw new InvalidTokenError('Invalid or unauthenticated refresh token.');
        }
      }
    } catch (err) {
      next(err);
    }
  }

  /**
   * Logs out the current session by revoking the refresh token family and clearing the cookie.
   */
  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];

      if (rawToken && typeof rawToken === 'string' && rawToken.trim() !== '') {
        try {
          const tokenHash = hashRefreshToken(rawToken.trim());
          const tokenRecord = await refreshTokenRepository.findByHash(tokenHash);
          if (tokenRecord) {
            await refreshTokenRepository.revokeFamily(tokenRecord.familyId);
          }
        } catch {
          // Ignore invalid hash formats during logout
        }
      }

      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Logged out successfully.',
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Logs out all sessions across all devices for the authenticated user.
   */
  async logoutAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        throw new AuthenticationRequiredError();
      }

      await refreshTokenRepository.revokeAllUserTokens(user.id);
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'All active sessions have been terminated successfully.',
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Returns current authenticated user profile and active project memberships.
   */
  async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userContext = req.user;
      if (!userContext) {
        throw new AuthenticationRequiredError();
      }

      const user = await prisma.user.findUnique({
        where: { id: userContext.id },
        select: {
          id: true,
          email: true,
          name: true,
          avatarUrl: true,
          role: true,
          isActive: true,
          createdAt: true,
          projectMemberships: {
            select: {
              projectId: true,
              roleTitle: true,
              project: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  status: true,
                  healthScore: true,
                },
              },
            },
          },
        },
      });

      if (!user || !user.isActive) {
        throw new UserInactiveError();
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        user,
      });
    } catch (err) {
      next(err);
    }
  }
}

export const authController = new AuthController();
