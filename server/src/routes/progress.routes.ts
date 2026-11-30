import { Router } from 'express';
import {
  completeTask,
  getMyProjects,
  getProjectProgress,
  startProject,
} from '../controllers/progress.controller';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

// Every route is scoped to the authenticated learner; no user id is accepted
// from the request, so one learner can never read or write another's progress.
router.get('/me', authenticate, getMyProjects);
router.post(
  '/start',
  authenticate,
  validateBody({ projectId: { type: 'string', required: true, min: 1, max: 64 } }),
  startProject
);
router.post(
  '/tasks/complete',
  authenticate,
  validateBody({
    projectId: { type: 'string', required: true, min: 1, max: 64 },
    phaseIndex: { type: 'number', required: true },
    taskIndex: { type: 'number', required: true },
  }),
  completeTask
);
router.get('/:projectId', authenticate, getProjectProgress);

export default router;
