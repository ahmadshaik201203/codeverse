/**
 * Phase C API tests — project enrolment and roadmap persistence.
 *
 * Roadmap ticks save progress but must never award XP, so these tests assert the
 * XP balance and the ledger stay untouched by completion.
 *
 * These exercise the real Express app, controllers, Mongoose models and the XP
 * ledger against an isolated database whose name must end in `_test`. No
 * external service is called: blueprints are seeded directly, exactly as the AI
 * controller would have saved them after a successful generation.
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { Blueprint } from '../models/Blueprint';
import { Enrollment } from '../models/Enrollment';
import { XpEvent } from '../models/XpEvent';
import { resetRateLimits } from '../middleware/rateLimit';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_phase_c_test';
const TEST_URI = process.env.TEST_MONGODB_URI?.trim() || DEFAULT_TEST_URI;
const TEST_DB_NAME = new URL(TEST_URI.replace('mongodb://', 'http://')).pathname.replace(/^\//, '');

if (!TEST_DB_NAME.endsWith('_test')) {
  throw new Error(
    `Refusing to run: test database "${TEST_DB_NAME}" must end with "_test". Set TEST_MONGODB_URI to an isolated database.`
  );
}

const PASSWORD = 'PhaseC#Strong2026';
const EMAIL = 'phase-c@codeverse.test';
const OTHER_EMAIL = 'phase-c-other@codeverse.test';
const SLUG = 'ai-ecommerce-platform';

let server: Server;
let baseUrl: string;
let token: string;
let otherToken: string;
let projectId: string;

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

const errorCode = (body: Record<string, unknown>): string | undefined =>
  (body.error as { code?: string } | undefined)?.code;

const register = async (email: string, fullName: string): Promise<string> => {
  const response = await api('/api/auth/register', {
    method: 'POST',
    body: {
      fullName,
      email,
      password: PASSWORD,
      college: 'Test College',
      department: 'Computer Science',
      year: '2nd Year',
    },
  });
  assert.equal(response.status, 201, 'test learner registration should succeed');
  return response.body.token as string;
};

const userXp = async (email: string): Promise<{ xp: number; badges: Array<{ id: string }> }> => {
  const user = await User.findOne({ email }).lean();
  return {
    xp: (user?.xp as number) ?? 0,
    badges: ((user?.badges ?? []) as Array<{ id: string }>).map((badge) => ({ id: badge.id })),
  };
};

const seedBlueprint = async (): Promise<void> => {
  const user = await User.findOne({ email: EMAIL });
  assert.ok(user);
  await Blueprint.create({
    userId: user._id,
    projectId,
    architecture:
      'A Next.js storefront talks to an Express API that persists products in MongoDB and serves AI recommendations.',
    steps: [
      {
        phase: 'Phase 1: Data model',
        tasks: ['Design the product schema', 'Seed the catalogue'],
        learningObjectives: ['Model data with MongoDB'],
        deliverables: ['A documented schema'],
      },
      {
        phase: 'Phase 2: Storefront',
        tasks: ['Build the catalogue page', 'Wire the cart state'],
        learningObjectives: ['Render server data safely'],
        deliverables: ['A working catalogue'],
      },
    ],
    bestPractices: ['Validate every request server-side.'],
    providerModel: 'gemini-2.5-flash',
    generatedAt: new Date(),
  });
};

describe('Phase C API (progress persistence)', () => {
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

    const project = await Project.create({
      title: 'AI E-commerce Platform',
      slug: SLUG,
      domainSlug: 'full-stack-development',
      category: 'AI',
      difficulty: 'Intermediate',
      description: 'Build a storefront with AI product recommendations.',
      problemStatement: 'Students need a realistic full-stack build.',
      estimatedTime: '10 hours',
      technologies: ['Next.js', 'Express', 'MongoDB'],
      skills: ['React', 'APIs'],
      tags: ['full-stack'],
    });
    projectId = String(project._id);

    token = await register(EMAIL, 'Phase C Student');
    otherToken = await register(OTHER_EMAIL, 'Phase C Other');
  });

  describe('authorization', () => {
    it('rejects unauthenticated access to every progress route', async () => {
      const me = await api('/api/progress/me');
      assert.equal(me.status, 401);

      const one = await api(`/api/progress/${SLUG}`);
      assert.equal(one.status, 401);

      const start = await api('/api/progress/start', {
        method: 'POST',
        body: { projectId },
      });
      assert.equal(start.status, 401);

      const complete = await api('/api/progress/tasks/complete', {
        method: 'POST',
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });
      assert.equal(complete.status, 401);

      assert.equal(await Enrollment.countDocuments({}), 0);
    });
  });

  describe('enrolment', () => {
    it('creates one enrolment per learner and project, idempotently', async () => {
      const first = await api('/api/progress/start', {
        method: 'POST',
        token,
        body: { projectId: SLUG },
      });
      assert.equal(first.status, 200);
      assert.equal(first.body.enrolled, true);
      assert.equal(first.body.hasBlueprint, false);

      const second = await api('/api/progress/start', {
        method: 'POST',
        token,
        body: { projectId },
      });
      assert.equal(second.status, 200);

      assert.equal(await Enrollment.countDocuments({}), 1);
      assert.equal(await Enrollment.countDocuments({ projectId }), 1);

      const mine = await api('/api/progress/me', { token });
      assert.equal(mine.status, 200);
      assert.equal(mine.body.count, 1);
      const entries = mine.body.enrollments as Array<{
        project: { slug: string };
        progress: { total: number; completed: number };
        hasBlueprint: boolean;
      }>;
      assert.equal(entries[0].project.slug, SLUG);
      assert.equal(entries[0].progress.total, 0);
      assert.equal(entries[0].hasBlueprint, false);
    });

    it('rejects a project that does not exist', async () => {
      const response = await api('/api/progress/start', {
        method: 'POST',
        token,
        body: { projectId: 'not-a-real-project' },
      });
      assert.equal(response.status, 404);
      assert.equal(errorCode(response.body), 'NOT_FOUND');
    });
  });

  describe('roadmap tasks', () => {
    it('refuses to complete a task before a blueprint exists', async () => {
      const response = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });
      assert.equal(response.status, 404);
      assert.equal(errorCode(response.body), 'BLUEPRINT_NOT_FOUND');
      assert.equal(await Enrollment.countDocuments({}), 0);
      assert.equal(await XpEvent.countDocuments({}), 0);
    });

    it('records a task once, awards no XP and rejects fabricated coordinates', async () => {
      await seedBlueprint();
      const xpBefore = (await userXp(EMAIL)).xp;

      const completed = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId: SLUG, phaseIndex: 0, taskIndex: 0 },
      });
      assert.equal(completed.status, 200);
      assert.equal(completed.body.duplicate, false);
      assert.equal(completed.body.xpEarned, undefined);
      const progress = completed.body.progress as { total: number; completed: number; percent: number };
      assert.deepEqual(progress, { total: 4, completed: 1, percent: 25 });

      const replay = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.body.duplicate, true);

      const enrollment = await Enrollment.findOne({ projectId });
      assert.ok(enrollment);
      assert.equal(enrollment.completedTasks.length, 1);
      assert.equal((await userXp(EMAIL)).xp, xpBefore);
      assert.equal(await XpEvent.countDocuments({}), 0);

      for (const body of [
        { projectId, phaseIndex: 9, taskIndex: 0 },
        { projectId, phaseIndex: 0, taskIndex: 9 },
        { projectId, phaseIndex: -1, taskIndex: 0 },
        { projectId, phaseIndex: 0.5, taskIndex: 0 },
      ]) {
        const response = await api('/api/progress/tasks/complete', {
          method: 'POST',
          token,
          body,
        });
        assert.equal(response.status, 422, `expected 422 for ${JSON.stringify(body)}`);
        assert.equal(errorCode(response.body), 'VALIDATION_ERROR');
      }

      assert.equal(await XpEvent.countDocuments({}), 0);
    });

    it('records concurrent ticks once and never loses a parallel update', async () => {
      await seedBlueprint();

      // Eight identical clicks at the same instant: exactly one entry may exist.
      const identical = await Promise.all(
        Array.from({ length: 8 }, () =>
          api('/api/progress/tasks/complete', {
            method: 'POST',
            token,
            body: { projectId, phaseIndex: 0, taskIndex: 0 },
          })
        )
      );
      for (const response of identical) assert.equal(response.status, 200);

      let enrollment = await Enrollment.findOne({ projectId });
      assert.equal(enrollment?.completedTasks.length, 1, 'concurrent duplicates must collapse');
      assert.equal(enrollment?.completedTasks[0].key, '0:0');

      // Different coordinates in parallel must all be recorded.
      const distinct = await Promise.all([
        api('/api/progress/tasks/complete', {
          method: 'POST',
          token,
          body: { projectId, phaseIndex: 0, taskIndex: 0 },
        }),
        api('/api/progress/tasks/complete', {
          method: 'POST',
          token,
          body: { projectId, phaseIndex: 0, taskIndex: 1 },
        }),
        api('/api/progress/tasks/complete', {
          method: 'POST',
          token,
          body: { projectId, phaseIndex: 1, taskIndex: 0 },
        }),
      ]);
      for (const response of distinct) assert.equal(response.status, 200);

      enrollment = await Enrollment.findOne({ projectId });
      assert.deepEqual(
        (enrollment?.completedTasks ?? []).map((entry) => entry.key).sort(),
        ['0:0', '0:1', '1:0']
      );

      // A regenerated blueprint plus parallel ticks: the stale key is replaced
      // without dropping the ticks recorded alongside it.
      await Blueprint.updateOne(
        { projectId },
        { $set: { 'steps.0.tasks': ['Regenerated first task', 'Seed the catalogue'] } }
      );

      const mixed = await Promise.all([
        api('/api/progress/tasks/complete', {
          method: 'POST',
          token,
          body: { projectId, phaseIndex: 0, taskIndex: 0 },
        }),
        api('/api/progress/tasks/complete', {
          method: 'POST',
          token,
          body: { projectId, phaseIndex: 1, taskIndex: 1 },
        }),
      ]);
      for (const response of mixed) assert.equal(response.status, 200);

      enrollment = await Enrollment.findOne({ projectId });
      const keys = (enrollment?.completedTasks ?? []).map((entry) => entry.key).sort();
      assert.deepEqual(keys, ['0:0', '0:1', '1:0', '1:1']);
      assert.equal(
        enrollment?.completedTasks.find((entry) => entry.key === '0:0')?.text,
        'Regenerated first task'
      );
    });

    it('does not tick new work when a regenerated blueprint reuses a completed position', async () => {
      await seedBlueprint();

      const completed = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });
      assert.equal(completed.status, 200);

      // Regeneration replaces the blueprint: same coordinates, different task.
      await Blueprint.updateOne(
        { projectId },
        { $set: { 'steps.0.tasks': ['A different first task', 'Seed the catalogue'] } }
      );

      const roadmap = await api(`/api/progress/${SLUG}`, { token });
      assert.equal(roadmap.status, 200);

      const progress = roadmap.body.progress as { total: number; completed: number };
      assert.equal(progress.total, 4);
      assert.equal(progress.completed, 0, 'stale completion must not mark the new task done');

      const firstPhase = (roadmap.body.roadmap as Array<{ tasks: Array<{ text: string; completed: boolean }> }>)[0];
      assert.equal(firstPhase.tasks[0].text, 'A different first task');
      assert.equal(firstPhase.tasks[0].completed, false);

      // The learner's own record is preserved rather than deleted.
      const enrollment = await Enrollment.findOne({ projectId });
      assert.equal(enrollment?.completedTasks.length, 1);
    });

    it('lets a task be ticked again once a regenerated blueprint replaces its work', async () => {
      await seedBlueprint();

      await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });

      await Blueprint.updateOne(
        { projectId },
        { $set: { 'steps.0.tasks': ['A different first task', 'Seed the catalogue'] } }
      );

      const retick = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });
      assert.equal(retick.status, 200);
      assert.equal(retick.body.duplicate, false);
      const progress = retick.body.progress as { total: number; completed: number };
      assert.equal(progress.total, 4);
      assert.equal(progress.completed, 1);

      const enrollment = await Enrollment.findOne({ projectId });
      assert.equal(enrollment?.completedTasks.length, 1);
      assert.equal(enrollment?.completedTasks[0].text, 'A different first task');

      const replay = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });
      assert.equal(replay.body.duplicate, true);
      assert.equal((await Enrollment.findOne({ projectId }))?.completedTasks.length, 1);
    });

    it('ignores client-supplied XP amounts and task lists', async () => {
      await seedBlueprint();

      const response = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: {
          projectId,
          phaseIndex: 0,
          taskIndex: 0,
          xp: 999999,
          amount: 999999,
          completedTasks: [{ key: '0:1' }, { key: '1:0' }],
          status: 'completed',
        },
      });

      assert.equal(response.status, 200);
      assert.equal(response.body.xpEarned, undefined);
      assert.equal((await userXp(EMAIL)).xp, 0);
      assert.equal(await XpEvent.countDocuments({}), 0);

      const enrollment = await Enrollment.findOne({ projectId });
      assert.ok(enrollment);
      assert.equal(enrollment.completedTasks.length, 1);
      assert.equal(enrollment.status, 'active');
    });

    it('persists completion across reads and completes the project exactly once', async () => {
      await seedBlueprint();

      const coordinates = [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
      ];

      for (const [phaseIndex, taskIndex] of coordinates) {
        const response = await api('/api/progress/tasks/complete', {
          method: 'POST',
          token,
          body: { projectId, phaseIndex, taskIndex },
        });
        assert.equal(response.status, 200);
      }

      // Reload, exactly as a page refresh would.
      const persisted = await api(`/api/progress/${SLUG}`, { token });
      assert.equal(persisted.status, 200);
      assert.equal(persisted.body.enrolled, true);
      const enrollment = persisted.body.enrollment as { status: string; completedTaskKeys: string[] };
      assert.equal(enrollment.status, 'completed');
      assert.equal(enrollment.completedTaskKeys.length, 4);
      assert.deepEqual(persisted.body.progress, { total: 4, completed: 4, percent: 100 });

      const user = await User.findOne({ email: EMAIL }).lean();
      assert.ok(user);
      assert.equal(user.xp, 0);
      assert.equal(await XpEvent.countDocuments({}), 0);
      assert.equal(user.completedProjects.length, 1);
      assert.equal(user.badges.filter((badge) => badge.id === 'project-finisher').length, 1);

      // Replaying a completed task must not duplicate the badge or add XP.
      const replay = await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 1, taskIndex: 1 },
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.body.duplicate, true);
      assert.equal((await userXp(EMAIL)).xp, 0);
      assert.equal((await userXp(EMAIL)).badges.length, 1);
    });
  });

  describe('isolation between learners', () => {
    it('never exposes one learner’s progress to another', async () => {
      await seedBlueprint();
      await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });

      const mine = await api('/api/progress/me', { token });
      assert.equal(mine.body.count, 1);

      const theirs = await api('/api/progress/me', { token: otherToken });
      assert.equal(theirs.status, 200);
      assert.equal(theirs.body.count, 0);

      const theirRoadmap = await api(`/api/progress/${SLUG}`, { token: otherToken });
      assert.equal(theirRoadmap.status, 200);
      assert.equal(theirRoadmap.body.enrolled, false);
      assert.equal((theirRoadmap.body.progress as { completed: number }).completed, 0);
      assert.equal((await userXp(OTHER_EMAIL)).xp, 0);
    });
  });

  describe('activity feed', () => {
    it('shows nothing for roadmap ticks, because they award no XP', async () => {
      await seedBlueprint();
      await api('/api/progress/tasks/complete', {
        method: 'POST',
        token,
        body: { projectId, phaseIndex: 0, taskIndex: 0 },
      });

      const activity = await api('/api/gamification/activity', { token });
      assert.equal(activity.status, 200);
      assert.deepEqual(activity.body.activity, []);
      assert.equal(await XpEvent.countDocuments({}), 0);

      const theirs = await api('/api/gamification/activity', { token: otherToken });
      assert.deepEqual(theirs.body.activity, []);
    });
  });
});
