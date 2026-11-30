import { Router } from 'express';
import {
  listArticles,
  listGithubReferences,
  listInterviewQuestions,
  listJobs,
} from '../controllers/integration.controller';
import { authenticate } from '../middleware/auth';
import { rateLimit, byUserOrIp } from '../middleware/rateLimit';
import { env } from '../config/env';

const router = Router();

/**
 * External APIs have their own (often anonymous) quotas, so CodeVerse never
 * exposes them unauthenticated and never lets one account spend the server's
 * whole budget. Reads are also cached server-side per query.
 */
const integrationsLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: env.integrationsRateLimitPerHour,
  keyPrefix: 'integrations',
  key: byUserOrIp,
  message: 'You have reached the limit for external lookups. Please try again later.',
});

router.use(authenticate);
router.use(integrationsLimiter);

router.get('/github/repos', listGithubReferences);
router.get('/interview/questions', listInterviewQuestions);
router.get('/jobs', listJobs);
router.get('/articles', listArticles);

export default router;
