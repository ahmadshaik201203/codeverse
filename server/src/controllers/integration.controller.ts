import { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/error';
import type { AuthRequest } from '../middleware/auth';
import {
  getDeveloperArticles,
  getGithubReferences,
  getInterviewQuestions,
  getJobListings,
} from '../services/externalApis';
import type { ExternalResult } from '../services/externalApis';

/**
 * Thin controllers over `services/externalApis`. They exist to validate query
 * input, require an authenticated caller and return one consistent envelope:
 * `{ data, meta }` on success, `{ error }` on failure.
 */

const respond = <T>(res: Response, result: ExternalResult<T>): void => {
  // The payload is time-sensitive and behind authentication; no shared caching.
  res.setHeader('Cache-Control', 'no-store');
  res.json({ data: result.items, meta: result.meta });
};

const requireUserId = (req: Request): string => {
  const userId = (req as AuthRequest).user?.id;
  if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  return userId;
};

const readString = (req: Request, name: string): string => {
  const raw = req.query[name];
  return typeof raw === 'string' ? raw.trim() : '';
};

const readLimit = (req: Request, fallback: number, max: number): number => {
  const parsed = Number.parseInt(readString(req, 'limit'), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, 1), max);
};

/** GitHub references for the technology a project is built with. */
export const listGithubReferences = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    requireUserId(req);

    const technology = readString(req, 'technology');
    if (technology.length < 2 || technology.length > 40) {
      throw new AppError(422, 'VALIDATION_ERROR', 'A technology name between 2 and 40 characters is required.');
    }

    respond(res, await getGithubReferences(technology, readLimit(req, 4, 6)));
  } catch (error) {
    next(error);
  }
};

/** Highest-voted Stack Overflow questions for one practice topic. */
export const listInterviewQuestions = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    requireUserId(req);

    const topic = readString(req, 'topic');
    if (!topic) {
      throw new AppError(422, 'VALIDATION_ERROR', 'A practice topic is required.');
    }

    respond(res, await getInterviewQuestions(topic, readLimit(req, 8, 10)));
  } catch (error) {
    next(error);
  }
};

/** Live job listings filtered by a role keyword. */
export const listJobs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    requireUserId(req);

    respond(res, await getJobListings(readString(req, 'role'), readLimit(req, 9, 12)));
  } catch (error) {
    next(error);
  }
};

/** Recent developer articles, optionally scoped to a tag. */
export const listArticles = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    requireUserId(req);

    respond(res, await getDeveloperArticles(readString(req, 'tag'), readLimit(req, 4, 6)));
  } catch (error) {
    next(error);
  }
};
