import { Router } from 'express';
import { getAllDomains, getDomainBySlug } from '../controllers/domain.controller';
import { getProjectsByDomain } from '../controllers/project.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

// The catalogue list stays behind authentication; only a single domain's
// read-only public detail is exposed for the marketing domain pages.
router.get('/', authenticate, getAllDomains);
router.get('/:slug', getDomainBySlug);
router.get('/:slug/projects', authenticate, getProjectsByDomain);

export default router;
