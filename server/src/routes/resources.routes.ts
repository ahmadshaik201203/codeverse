import { Router } from 'express';
import {
  addBookmark,
  archiveResource,
  createResource,
  getResource,
  listBookmarks,
  listCategories,
  listResources,
  recommendResources,
  removeBookmark,
  setProgress,
  updateResource,
} from '../controllers/resources.controller';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

// Catalogue reads. Personal state (bookmark, progress) is resolved from the
// authenticated user, so no user id is ever accepted from the request.
router.get('/categories', authenticate, listCategories);
router.get('/recommended', authenticate, recommendResources);
router.get('/bookmarks', authenticate, listBookmarks);
router.get('/', authenticate, listResources);

// Admin catalogue management. `requireRole` re-reads the role from MongoDB.
router.post('/', authenticate, requireRole('admin'), createResource);
router.patch('/:slug', authenticate, requireRole('admin'), updateResource);
router.delete('/:slug', authenticate, requireRole('admin'), archiveResource);

// Per-learner actions. Both are idempotent.
router.post('/:slug/bookmark', authenticate, addBookmark);
router.delete('/:slug/bookmark', authenticate, removeBookmark);
router.put('/:slug/progress', authenticate, setProgress);

router.get('/:slug', authenticate, getResource);

export default router;
