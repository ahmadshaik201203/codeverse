import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { AppError } from './error';
import { verifyFirebaseIdToken } from '../services/firebaseIdToken';
import { resolveFirebaseAccount, logProvisioning } from '../services/firebaseAccount';

export type UserRole = 'student' | 'faculty' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  firebaseUid?: string;
  firebaseEmail?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

interface TokenPayload extends jwt.JwtPayload {
  id?: unknown;
  email?: unknown;
  role?: unknown;
  version?: unknown;
}

const ROLES: readonly UserRole[] = ['student', 'faculty', 'admin'];

export const normalizeRole = (value: unknown): UserRole =>
  typeof value === 'string' && (ROLES as readonly string[]).includes(value)
    ? (value as UserRole)
    : 'student';

const unauthorized = (res: Response, requestId: string, code: string, message: string): void => {
  res.status(401).json({ error: { code, message }, requestId });
};

const isEmailOtpEndpoint = (req: AuthRequest): boolean =>
  req.baseUrl === '/api/auth' &&
  (req.path === '/email-otp/request' || req.path === '/email-otp/verify');

const emailVerificationRequired = (res: Response, requestId: string): void => {
  res.status(403).json({
    error: {
      code: 'EMAIL_VERIFICATION_REQUIRED',
      message: 'Verify your email address before using CodeVerse.',
    },
    requestId,
  });
};

/**
 * Resolves a verified Firebase identity to a CodeVerse account.
 *
 * The identity itself always comes from the verified token. Account selection
 * and creation live in `resolveFirebaseAccount`, which prefers the Firebase UID,
 * links by email only when the claim is verified, refuses ambiguous ownership,
 * and never writes a role from the request. The role attached here is advisory;
 * `requireRole` re-reads it from the database.
 */
const authenticateFirebaseToken = async (
  idToken: string,
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const verified = await verifyFirebaseIdToken(idToken);
    const account = await resolveFirebaseAccount(verified);

    if (account.created) logProvisioning(account, verified.signInProvider);

    req.user = {
      id: String(account.user._id),
      email: typeof account.user.email === 'string' ? account.user.email : '',
      role: normalizeRole((account.user as { role?: unknown }).role),
      firebaseUid: verified.uid,
      ...(verified.email ? { firebaseEmail: verified.email } : {}),
    };

    if (account.user.emailVerified === false && !isEmailOtpEndpoint(req)) {
      emailVerificationRequired(res, req.id);
      return;
    }

    next();
  } catch (error) {
    if (error instanceof AppError) {
      res
        .status(error.status)
        .json({ error: { code: error.code, message: error.message }, requestId: req.id });
      return;
    }
    next(error);
  }
};

/**
 * Verifies the bearer token. Two token types are accepted:
 *
 *  1. The application JWT issued by this server (unchanged behaviour).
 *  2. A Firebase ID token, verified with the Firebase Admin SDK.
 *
 * The two are distinguished by the unverified `iss` claim purely to choose a
 * verification path; no identity is read until the chosen path has
 * cryptographically verified the token.
 */
export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    unauthorized(res, req.id, 'UNAUTHORIZED', 'Authorization denied. No token provided.');
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    unauthorized(res, req.id, 'UNAUTHORIZED', 'Authorization denied. No token provided.');
    return;
  }

  const unverified = jwt.decode(token) as { iss?: unknown } | null;
  const issuer = typeof unverified?.iss === 'string' ? unverified.iss : '';

  if (issuer.startsWith('https://securetoken.google.com/')) {
    await authenticateFirebaseToken(token, req, res, next);
    return;
  }

  let decoded: TokenPayload;
  try {
    decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as TokenPayload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      unauthorized(res, req.id, 'TOKEN_EXPIRED', 'Token expired. Please login again.');
      return;
    }
    unauthorized(res, req.id, 'INVALID_TOKEN', 'Invalid token. Authorization failed.');
    return;
  }

  if (!decoded || typeof decoded.id !== 'string' || decoded.id.length === 0) {
    unauthorized(res, req.id, 'INVALID_TOKEN', 'Invalid token. Authorization failed.');
    return;
  }

  try {
    const user = await User.findById(decoded.id)
      .select('email role emailVerified authVersion')
      .lean();
    if (!user) {
      unauthorized(res, req.id, 'UNAUTHORIZED', 'Account no longer exists.');
      return;
    }

    const authVersion = (user as { authVersion?: number }).authVersion ?? 0;
    const tokenVersion = typeof decoded.version === 'number' ? decoded.version : 0;
    if (tokenVersion !== authVersion) {
      unauthorized(res, req.id, 'INVALID_TOKEN', 'Invalid token. Authorization failed.');
      return;
    }

    if (user.emailVerified === false && !isEmailOtpEndpoint(req)) {
      emailVerificationRequired(res, req.id);
      return;
    }

    req.user = {
      id: decoded.id,
      email: typeof user.email === 'string' ? user.email : '',
      // Role in the token is advisory only; requireRole re-checks the database.
      role: normalizeRole((user as { role?: unknown }).role),
    };

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Authoritative role gate. Always reads the role from the database so a role
 * change takes effect immediately and a forged/stale token cannot grant access.
 */
export const requireRole =
  (...allowed: UserRole[]) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      unauthorized(res, req.id, 'UNAUTHORIZED', 'Authentication required.');
      return;
    }

    try {
      const user = await User.findById(req.user.id).select('role').lean();

      if (!user) {
        unauthorized(res, req.id, 'UNAUTHORIZED', 'Account no longer exists.');
        return;
      }

      const role = normalizeRole((user as { role?: unknown }).role);

      if (!allowed.includes(role)) {
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'You do not have permission to perform this action.',
          },
          requestId: req.id,
        });
        return;
      }

      req.user.role = role;
      next();
    } catch (error) {
      next(error);
    }
  };
