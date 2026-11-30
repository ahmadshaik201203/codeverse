/**
 * Explore & Learn API tests.
 *
 * Exercises the real Express app, controllers, Mongoose models and the curated
 * catalogue against an isolated database whose name must end in `_test`.
 *
 * Everything asserted here is server behaviour: catalogue search and filtering,
 * bookmark idempotency, per-user isolation of saved resources and progress, and
 * admin-only catalogue management. No external site is contacted.
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { User } from '../models/User';
import {
  LearningCategory,
  LearningResource,
  UserBookmark,
  UserResourceProgress,
} from '../models/LearningResource';
import { learningCategories } from '../data/learningCategories';
import { learningResources } from '../data/learningResources';
import { resetRateLimits } from '../middleware/rateLimit';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_resources_test';
const TEST_URI = process.env.TEST_MONGODB_URI?.trim() || DEFAULT_TEST_URI;
const TEST_DB_NAME = new URL(TEST_URI.replace('mongodb://', 'http://')).pathname.replace(/^\//, '');

if (!TEST_DB_NAME.endsWith('_test')) {
  throw new Error(
    `Refusing to run: test database "${TEST_DB_NAME}" must end with "_test". Set TEST_MONGODB_URI to an isolated database.`
  );
}

const PASSWORD = 'Keystone#2026Strong';
const EMAIL = 'resources@codeverse.test';
const OTHER_EMAIL = 'resources-other@codeverse.test';
const ADMIN_EMAIL = 'resources-admin@codeverse.test';

let server: Server;
let baseUrl: string;
let token: string;
let otherToken: string;
let adminToken: string;

interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}

const api = async (
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {}
): Promise<ApiResponse> => {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const text = await response.text();
  let body: Record<string, unknown> = {};
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = { raw: text };
    }
  }
  return { status: response.status, body };
};

const register = async (email: string, fullName: string): Promise<string> => {
  const response = await api('/api/auth/register', {
    method: 'POST',
    body: {
      fullName,
      email,
      password: PASSWORD,
      college: 'Test College',
      department: 'Computer Science',
      year: '3rd Year',
    },
  });
  assert.equal(response.status, 201, `registration for ${email} failed: ${JSON.stringify(response.body)}`);
  return response.body.token as string;
};

const itemsOf = (body: Record<string, unknown>): Array<Record<string, unknown>> =>
  (body.items ?? []) as Array<Record<string, unknown>>;

const seedCatalogue = async (): Promise<void> => {
  await LearningCategory.insertMany(learningCategories.map((category) => ({ ...category })));
  await LearningResource.insertMany(
    learningResources.map((resource) => ({
      ...resource,
      attribution: `Curated via ${resource.source}.`,
      licenseNote: 'Metadata only; links to the original resource.',
      featured: resource.featured ?? false,
      order: resource.order ?? 0,
      active: true,
    }))
  );
};

describe('Explore & Learn API', () => {
  before(async () => {
    await mongoose.connect(TEST_URI);
    console.log(`[tests] isolated database: ${TEST_DB_NAME}`);

    server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    if (mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase();
    }
    await mongoose.disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(async () => {
    resetRateLimits();
    if (mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase();
    }

    await seedCatalogue();

    token = await register(EMAIL, 'Resource Student');
    otherToken = await register(OTHER_EMAIL, 'Other Student');

    adminToken = await register(ADMIN_EMAIL, 'Resource Admin');
    // The role is read from the database on every privileged request.
    await User.updateOne({ email: ADMIN_EMAIL }, { $set: { role: 'admin' } });
  });

  describe('authorization', () => {
    it('rejects unauthenticated access to the catalogue and to personal state', async () => {
      const list = await api('/api/resources');
      assert.equal(list.status, 401);

      const categories = await api('/api/resources/categories');
      assert.equal(categories.status, 401);

      const bookmarks = await api('/api/resources/bookmarks');
      assert.equal(bookmarks.status, 401);

      const detail = await api('/api/resources/python-tutorial');
      assert.equal(detail.status, 401);

      const save = await api('/api/resources/python-tutorial/bookmark', { method: 'POST' });
      assert.equal(save.status, 401);

      const progress = await api('/api/resources/python-tutorial/progress', {
        method: 'PUT',
        body: { status: 'completed' },
      });
      assert.equal(progress.status, 401);

      assert.equal(await UserBookmark.countDocuments({}), 0);
      assert.equal(await UserResourceProgress.countDocuments({}), 0);
    });

    it('refuses catalogue management for a student account', async () => {
      const created = await api('/api/resources', {
        method: 'POST',
        token,
        body: {
          title: 'Not allowed',
          description: 'Should never be created.',
          category: 'languages',
          subcategory: 'Python',
          provider: 'Test',
          url: 'https://example.com/not-allowed',
          difficulty: 'beginner',
          pricing: 'free',
          format: 'tutorial',
        },
      });
      assert.equal(created.status, 403);

      const archived = await api('/api/resources/python-tutorial', {
        method: 'DELETE',
        token,
      });
      assert.equal(archived.status, 403);

      assert.equal(await LearningResource.countDocuments({ slug: 'not-allowed' }), 0);
    });
  });

  describe('catalogue', () => {
    it('serves the curated catalogue with pagination', async () => {
      const first = await api('/api/resources?limit=5&page=1&sort=title', { token });
      assert.equal(first.status, 200);
      assert.equal(itemsOf(first.body).length, 5);
      assert.equal(first.body.total, learningResources.length);
      assert.equal(first.body.pages, Math.ceil(learningResources.length / 5));

      const second = await api('/api/resources?limit=5&page=2&sort=title', { token });
      assert.equal(second.status, 200);
      const firstSlugs = itemsOf(first.body).map((item) => item.slug);
      const secondSlugs = itemsOf(second.body).map((item) => item.slug);
      assert.equal(
        firstSlugs.some((slug) => secondSlugs.includes(slug)),
        false,
        'pages must not overlap'
      );
    });

    it('exposes the eight categories with live counts', async () => {
      const response = await api('/api/resources/categories', { token });
      assert.equal(response.status, 200);
      const categories = response.body.categories as Array<{ slug: string; count: number }>;
      assert.equal(categories.length, 8);
      const sum = categories.reduce((total, category) => total + category.count, 0);
      assert.equal(sum, learningResources.length);
    });

    it('filters by category, difficulty, pricing and format', async () => {
      const languages = await api('/api/resources?category=languages&limit=48', { token });
      assert.equal(languages.status, 200);
      assert.ok(itemsOf(languages.body).length > 0);
      assert.ok(itemsOf(languages.body).every((item) => item.category === 'languages'));

      const beginner = await api('/api/resources?difficulty=beginner&limit=48', { token });
      assert.ok(itemsOf(beginner.body).every((item) => item.difficulty === 'beginner'));

      const paid = await api('/api/resources?pricing=paid', { token });
      assert.ok(itemsOf(paid.body).every((item) => item.pricing === 'paid'));

      const books = await api('/api/resources?format=book&limit=48', { token });
      assert.ok(itemsOf(books.body).every((item) => item.format === 'book'));

      const unknown = await api('/api/resources?difficulty=expert', { token });
      assert.equal(unknown.status, 422);
    });

    it('searches titles, descriptions and tags case-insensitively', async () => {
      const python = await api('/api/resources?q=PYTHON&limit=48', { token });
      assert.equal(python.status, 200);
      assert.ok(itemsOf(python.body).length > 0);
      assert.ok(
        itemsOf(python.body).every((item) =>
          JSON.stringify(item).toLowerCase().includes('python')
        )
      );

      const nothing = await api('/api/resources?q=zzzz-no-such-resource', { token });
      assert.equal(nothing.status, 200);
      assert.equal(itemsOf(nothing.body).length, 0);
      assert.equal(nothing.body.total, 0);

      const regexAttempt = await api('/api/resources?q=.*', { token });
      assert.equal(regexAttempt.status, 200);
      assert.equal(itemsOf(regexAttempt.body).length, 0, 'search input must be escaped');
    });

    it('returns a detail page with attribution and related resources', async () => {
      const detail = await api('/api/resources/python-tutorial', { token });
      assert.equal(detail.status, 200);
      const resource = detail.body.resource as Record<string, unknown>;
      assert.equal(resource.slug, 'python-tutorial');
      assert.equal(resource.category, 'languages');
      assert.equal(resource.bookmarked, false);
      assert.equal(resource.progress, null);
      assert.ok(String(resource.source).length > 0);
      assert.ok(String(resource.url).startsWith('https://'));
      assert.equal(String(resource.licenseNote).includes('Metadata only'), true);

      const related = detail.body.related as Array<Record<string, unknown>>;
      assert.ok(related.length > 0);
      assert.ok(related.every((item) => item.slug !== 'python-tutorial'));

      const missing = await api('/api/resources/does-not-exist', { token });
      assert.equal(missing.status, 404);
    });

    it('recommends catalogue entries for a domain and for a milestone query', async () => {
      const domain = await api('/api/resources/recommended?domain=full-stack-development', {
        token,
      });
      assert.equal(domain.status, 200);
      assert.ok(itemsOf(domain.body).length > 0);
      const allowedTags = ['full-stack', 'react', 'nodejs', 'nextjs', 'web', 'typescript'];
      const allowedSubcategories = ['Full Stack', 'Web Development', 'Frontend', 'Backend'];
      assert.ok(
        itemsOf(domain.body).every((item) => {
          const tags = (item.tags ?? []) as string[];
          return (
            tags.some((tag) => allowedTags.includes(tag)) ||
            allowedSubcategories.includes(String(item.subcategory))
          );
        }),
        'domain picks must come from the mapped tags or subcategories'
      );

      const milestone = await api('/api/resources/recommended?q=python&limit=3', { token });
      assert.equal(milestone.status, 200);
      assert.ok(itemsOf(milestone.body).length <= 3);
    });
  });

  describe('bookmarks', () => {
    it('saves a resource once and returns it in the learner’s list', async () => {
      const save = await api('/api/resources/rust-book/bookmark', { method: 'POST', token });
      assert.equal(save.status, 200);
      assert.equal(save.body.bookmarked, true);

      const again = await api('/api/resources/rust-book/bookmark', { method: 'POST', token });
      assert.equal(again.status, 200);
      assert.equal(await UserBookmark.countDocuments({}), 1, 'saving twice must not duplicate');

      const saved = await api('/api/resources/bookmarks', { token });
      assert.equal(saved.status, 200);
      assert.equal(saved.body.count, 1);
      assert.equal(itemsOf(saved.body)[0]?.slug, 'rust-book');

      const detail = await api('/api/resources/rust-book', { token });
      assert.equal((detail.body.resource as Record<string, unknown>).bookmarked, true);
    });

    it('keeps bookmarks private and deletes only the caller’s own', async () => {
      await api('/api/resources/rust-book/bookmark', { method: 'POST', token });

      const otherSaved = await api('/api/resources/bookmarks', { token: otherToken });
      assert.equal(otherSaved.body.count, 0);

      const otherDetail = await api('/api/resources/rust-book', { token: otherToken });
      assert.equal((otherDetail.body.resource as Record<string, unknown>).bookmarked, false);

      const removed = await api('/api/resources/rust-book/bookmark', {
        method: 'DELETE',
        token: otherToken,
      });
      assert.equal(removed.status, 200);
      assert.equal(
        await UserBookmark.countDocuments({}),
        1,
        'another learner cannot remove the bookmark'
      );

      await api('/api/resources/rust-book/bookmark', { method: 'DELETE', token });
      assert.equal(await UserBookmark.countDocuments({}), 0);
    });
  });

  describe('progress', () => {
    it('records start and completion for the signed-in learner only', async () => {
      const started = await api('/api/resources/fastai-course/progress', {
        method: 'PUT',
        token,
        body: { status: 'started' },
      });
      assert.equal(started.status, 200);
      const startedProgress = started.body.progress as Record<string, unknown>;
      assert.equal(startedProgress.status, 'started');
      assert.equal(startedProgress.completedAt, null);

      const completed = await api('/api/resources/fastai-course/progress', {
        method: 'PUT',
        token,
        body: { status: 'completed' },
      });
      assert.equal(completed.status, 200);
      const completedProgress = completed.body.progress as Record<string, unknown>;
      assert.equal(completedProgress.status, 'completed');
      assert.ok(completedProgress.completedAt);

      // Repeating completion keeps the original timestamp.
      const repeated = await api('/api/resources/fastai-course/progress', {
        method: 'PUT',
        token,
        body: { status: 'completed' },
      });
      assert.equal(
        String((repeated.body.progress as Record<string, unknown>).completedAt),
        String(completedProgress.completedAt)
      );

      const mine = await api('/api/resources/fastai-course', { token });
      assert.equal(
        ((mine.body.resource as Record<string, unknown>).progress as Record<string, unknown>).status,
        'completed'
      );

      const theirs = await api('/api/resources/fastai-course', { token: otherToken });
      assert.equal((theirs.body.resource as Record<string, unknown>).progress, null);
      assert.equal(await UserResourceProgress.countDocuments({}), 1);
    });

    it('rejects invalid progress states without writing anything', async () => {
      const invalid = await api('/api/resources/fastai-course/progress', {
        method: 'PUT',
        token,
        body: { status: 'finished' },
      });
      assert.equal(invalid.status, 422);

      const missing = await api('/api/resources/does-not-exist/progress', {
        method: 'PUT',
        token,
        body: { status: 'completed' },
      });
      assert.equal(missing.status, 404);

      assert.equal(await UserResourceProgress.countDocuments({}), 0);
    });
  });

  describe('admin catalogue management', () => {
    const payload = {
      title: 'Verified Test Resource',
      description: 'A resource created by the admin API test.',
      category: 'languages',
      subcategory: 'Go',
      provider: 'Test Provider',
      url: 'https://example.com/verified-test-resource',
      difficulty: 'beginner',
      pricing: 'free',
      format: 'tutorial',
      tags: ['go', 'test'],
    };

    it('creates, updates and archives a resource', async () => {
      const created = await api('/api/resources', {
        method: 'POST',
        token: adminToken,
        body: payload,
      });
      assert.equal(created.status, 201);
      const slug = (created.body.resource as Record<string, unknown>).slug as string;
      assert.equal(slug, 'verified-test-resource');

      const duplicateUrl = await api('/api/resources', {
        method: 'POST',
        token: adminToken,
        body: { ...payload, title: 'Another', slug: 'another-slug' },
      });
      assert.equal(duplicateUrl.status, 409);

      const updated = await api(`/api/resources/${slug}`, {
        method: 'PATCH',
        token: adminToken,
        body: { ...payload, difficulty: 'advanced', title: 'Updated Test Resource' },
      });
      assert.equal(updated.status, 200);
      assert.equal((updated.body.resource as Record<string, unknown>).difficulty, 'advanced');

      const archived = await api(`/api/resources/${slug}`, {
        method: 'DELETE',
        token: adminToken,
      });
      assert.equal(archived.status, 200);

      const gone = await api(`/api/resources/${slug}`, { token });
      assert.equal(gone.status, 404);

      const listed = await api('/api/resources?q=Verified%20Test%20Resource', { token });
      assert.equal(itemsOf(listed.body).length, 0);
    });

    it('rejects malformed catalogue entries', async () => {
      const badUrl = await api('/api/resources', {
        method: 'POST',
        token: adminToken,
        body: { ...payload, url: 'javascript:alert(1)' },
      });
      assert.equal(badUrl.status, 422);

      const badCategory = await api('/api/resources', {
        method: 'POST',
        token: adminToken,
        body: { ...payload, category: 'not-a-category' },
      });
      assert.equal(badCategory.status, 422);

      assert.equal(await LearningResource.countDocuments({ slug: 'verified-test-resource' }), 0);
    });
  });
});
