/**
 * Phase A API tests.
 *
 * Runs against the real Express app and an *isolated* database whose name must
 * end in `_test`; it is dropped between tests. The development database
 * (`codeverse`) is never referenced or written.
 *
 * Command: npm test (from `server/`)
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { User } from '../models/User';
import { Project } from '../models/Project';
import { CommunityPost } from '../models/CommunityPost';
import { resetRateLimits } from '../middleware/rateLimit';
import {
  recordVerifiedSkill,
  MAX_SKILL_SCORE,
  VERIFIED_TASK_SKILL_POINTS,
} from '../services/skillService';
import { aiGateway } from '../services/aiGateway';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_phase_a_test';
const TEST_URI = process.env.TEST_MONGODB_URI?.trim() || DEFAULT_TEST_URI;
const TEST_DB_NAME = new URL(TEST_URI.replace('mongodb://', 'http://')).pathname.replace(/^\//, '');

if (!TEST_DB_NAME.endsWith('_test')) {
  throw new Error(
    `Refusing to run: test database "${TEST_DB_NAME}" must end with "_test". Set TEST_MONGODB_URI to an isolated database.`
  );
}

const PASSWORD = 'PhaseA#Strong2026';
const BLUEPRINT_PROJECT_ID = '64b7f0c2f1a2b3c4d5e6f7a8';

let server: Server;
let baseUrl: string;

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

const registerStudent = async (email = 'phase-a@codeverse.test') =>
  api('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Phase A Student',
      email,
      password: PASSWORD,
      college: 'Test College',
      department: 'Computer Science',
      year: '2nd Year',
    },
  });

const loginStudent = async (email = 'phase-a@codeverse.test') => {
  const response = await api('/api/auth/login', {
    method: 'POST',
    body: { email, password: PASSWORD },
  });
  assert.equal(response.status, 200, 'login should succeed for a registered student');
  return response.body.token as string;
};

describe('Phase A API', () => {
  before(async () => {
    // Tests must exercise the "provider not configured" path deterministically.
    delete process.env.GEMINI_API_KEY;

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
  });

  describe('project catalogue', () => {
    it('requires an authenticated account to list or open a project', async () => {
      await Project.create({
        title: 'Vector Search Catalogue',
        slug: 'vector-search-catalogue',
        domainSlug: 'generative-ai',
        category: 'AI',
        difficulty: 'Advanced',
        description: 'Build search over vector embeddings.',
        problemStatement: 'Find relevant documents.',
        estimatedTime: '12 hours',
        skills: ['Embeddings'],
        technologies: ['Python'],
        tags: ['AI'],
      });

      assert.equal((await api('/api/projects')).status, 401);
      assert.equal((await api('/api/projects/vector-search-catalogue')).status, 401);
    });

    it('filters the catalogue and resolves project details by slug and id', async () => {
      const registration = await registerStudent();
      const token = registration.body.token as string;
      const matching = await Project.create({
        title: 'Vector Search Catalogue',
        slug: 'vector-search-catalogue',
        domainSlug: 'generative-ai',
        category: 'AI',
        difficulty: 'Advanced',
        description: 'Build search over vector embeddings.',
        problemStatement: 'Find relevant documents.',
        estimatedTime: '12 hours',
        skills: ['Embeddings'],
        technologies: ['Python'],
        tags: ['AI'],
        popularity: 80,
      });
      await Project.create({
        title: 'Basic Web Portfolio',
        slug: 'basic-web-portfolio',
        domainSlug: 'full-stack-development',
        category: 'Web',
        difficulty: 'Beginner',
        description: 'Build a simple personal portfolio.',
        problemStatement: 'Present projects clearly.',
        estimatedTime: '4 hours',
        skills: ['HTML'],
        technologies: ['HTML', 'CSS'],
        tags: ['Web'],
        popularity: 10,
      });

      const listing = await api(
        '/api/projects?search=VECTOR&tag=AI&difficulty=Advanced&sort=popularity',
        { token }
      );
      assert.equal(listing.status, 200);
      assert.equal(listing.body.count, 1);
      assert.equal(
        ((listing.body.projects as Array<{ slug: string }>)[0]).slug,
        'vector-search-catalogue'
      );

      const bySlug = await api('/api/projects/vector-search-catalogue', { token });
      assert.equal(bySlug.status, 200);
      assert.equal((bySlug.body.project as { _id: string })._id, String(matching._id));

      const byId = await api(`/api/projects/${matching._id}`, { token });
      assert.equal(byId.status, 200);
      assert.equal((byId.body.project as { slug: string }).slug, 'vector-search-catalogue');
    });

    it('escapes search text rather than treating it as a regular expression', async () => {
      const registration = await registerStudent();
      const token = registration.body.token as string;
      await Project.create({
        title: 'Regular Search Project',
        slug: 'regular-search-project',
        domainSlug: 'full-stack-development',
        category: 'Web',
        difficulty: 'Beginner',
        description: 'A project with searchable words.',
        problemStatement: 'Test safe search input.',
        estimatedTime: '4 hours',
        skills: ['HTML'],
        technologies: ['HTML'],
        tags: ['Web'],
      });

      const response = await api('/api/projects?search=.*', { token });
      assert.equal(response.status, 200);
      assert.equal(response.body.count, 0);
    });
  });

  describe('authentication', () => {
    it('registers a student and returns a usable session token', async () => {
      const response = await registerStudent();

      assert.equal(response.status, 201);
      assert.equal(typeof response.body.token, 'string');
      assert.equal((response.body.user as { email: string }).email, 'phase-a@codeverse.test');
      assert.equal((response.body.user as { password?: string }).password, undefined);
    });

    it('rejects a duplicate email with 409', async () => {
      await registerStudent();
      const duplicate = await registerStudent();

      assert.equal(duplicate.status, 409);
      assert.equal(errorCode(duplicate.body), 'EMAIL_IN_USE');
    });

    it('rejects a weak password with 422 before creating an account', async () => {
      const weak = await api('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Weak Password',
          email: 'weak@codeverse.test',
          password: '123456789012',
          college: 'Test College',
          department: 'CS',
          year: '1st Year',
        },
      });

      assert.equal(weak.status, 422);
      assert.equal(errorCode(weak.body), 'WEAK_PASSWORD');
      assert.equal(await User.countDocuments({ email: 'weak@codeverse.test' }), 0);
    });

    it('answers the same 401 for a wrong password and an unknown email', async () => {
      await registerStudent();

      const wrongPassword = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'phase-a@codeverse.test', password: 'WrongPassword#2026' },
      });
      const unknownEmail = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'nobody@codeverse.test', password: PASSWORD },
      });

      assert.equal(wrongPassword.status, 401);
      assert.equal(unknownEmail.status, 401);
      assert.equal(errorCode(wrongPassword.body), 'INVALID_CREDENTIALS');
      assert.equal(
        (wrongPassword.body.error as { message: string }).message,
        (unknownEmail.body.error as { message: string }).message
      );
    });

    it('rejects an unauthenticated /auth/me request with 401', async () => {
      const response = await api('/api/auth/me');
      assert.equal(response.status, 401);
      assert.equal(errorCode(response.body), 'UNAUTHORIZED');
    });

    it('returns the signed-in user for /auth/me', async () => {
      await registerStudent();
      const token = await loginStudent();
      const response = await api('/api/auth/me', { token });

      assert.equal(response.status, 200);
      const user = (response.body.user ?? response.body) as { email?: string };
      assert.equal(user.email, 'phase-a@codeverse.test');
    });

    it('never invents a college, department or year for a new account', async () => {
      const user = await User.create({
        fullName: 'No Details Supplied',
        email: 'no-details@codeverse.test',
      });

      assert.equal(user.college, '');
      assert.equal(user.department, '');
      assert.equal(user.year, '');
    });

    it('lets a learner edit only their own profile fields', async () => {
      await registerStudent('profile-a@codeverse.test');
      await registerStudent('profile-b@codeverse.test');
      const tokenA = await loginStudent('profile-a@codeverse.test');
      const tokenB = await loginStudent('profile-b@codeverse.test');

      const updated = await api('/api/auth/me', {
        method: 'PATCH',
        token: tokenA,
        body: {
          college: 'Real College',
          department: '',
          year: '3rd Year',
          bio: 'Building things.',
          githubUrl: 'https://github.com/example',
        },
      });

      assert.equal(updated.status, 200);
      const patched = updated.body.user as Record<string, string>;
      assert.equal(patched.college, 'Real College');
      assert.equal(patched.department, '', 'an empty string clears a field back to not provided');
      assert.equal(patched.year, '3rd Year');
      assert.equal(patched.bio, 'Building things.');
      assert.equal(patched.githubUrl, 'https://github.com/example');
      assert.equal(patched.password, undefined, 'the password hash is never returned');

      const refreshed = await api('/api/auth/me', { token: tokenA });
      const refreshedUser = refreshed.body.user as Record<string, string>;
      assert.equal(refreshedUser.college, 'Real College');
      assert.equal(refreshedUser.bio, 'Building things.');
      assert.equal(refreshedUser.githubUrl, 'https://github.com/example');

      // Privilege and identity fields are not part of the allowlist.
      const escalation = await api('/api/auth/me', {
        method: 'PATCH',
        token: tokenA,
        body: { role: 'admin', xp: 9999, email: 'attacker@codeverse.test' },
      });
      assert.equal(escalation.status, 400);
      assert.equal(errorCode(escalation.body), 'VALIDATION_ERROR');

      const stored = await User.findOne({ email: 'profile-a@codeverse.test' });
      assert.equal(stored?.role, 'student');
      assert.equal(stored?.xp, 0);
      assert.equal(stored?.email, 'profile-a@codeverse.test');

      // Another learner's profile is untouched and unreadable through this route.
      const other = await api('/api/auth/me', { token: tokenB });
      assert.equal((other.body.user as Record<string, string>).college, 'Test College');

      const badUrl = await api('/api/auth/me', {
        method: 'PATCH',
        token: tokenA,
        body: { githubUrl: 'javascript:alert(1)' },
      });
      assert.equal(badUrl.status, 422);

      const badYear = await api('/api/auth/me', {
        method: 'PATCH',
        token: tokenA,
        body: { year: '7th Year' },
      });
      assert.equal(badYear.status, 422);

      const anonymous = await api('/api/auth/me', {
        method: 'PATCH',
        body: { bio: 'Anonymous edit' },
      });
      assert.equal(anonymous.status, 401);
    });

    it('rejects an empty login body with a 422 validation error', async () => {
      const response = await api('/api/auth/login', { method: 'POST', body: {} });

      assert.equal(response.status, 422);
      assert.equal(errorCode(response.body), 'VALIDATION_ERROR');
    });
  });

  describe('community discussions', () => {
    it('persists discussions and replies and makes upvotes idempotent', async () => {
      await registerStudent('community@codeverse.test');
      const token = await loginStudent('community@codeverse.test');

      const created = await api('/api/community/posts', {
        method: 'POST',
        token,
        body: {
          title: 'Choosing a React state library',
          content: 'What should I consider before choosing one for a small project?',
          tags: ['React'],
        },
      });
      assert.equal(created.status, 201);
      const createdPost = created.body.post as { _id: string };

      const reply = await api(`/api/community/posts/${createdPost._id}/replies`, {
        method: 'POST',
        token,
        body: { content: 'Compare the maintenance cost and ecosystem first.' },
      });
      assert.equal(reply.status, 201);

      const firstVote = await api(`/api/community/posts/${createdPost._id}/upvote`, {
        method: 'POST',
        token,
      });
      const repeatedVote = await api(`/api/community/posts/${createdPost._id}/upvote`, {
        method: 'POST',
        token,
      });
      assert.equal(firstVote.status, 200);
      assert.equal(repeatedVote.body.upvotes, firstVote.body.upvotes);

      const results = await api('/api/community/posts?search=state%20library');
      assert.equal(results.status, 200);
      const posts = results.body.posts as Array<{
        title: string;
        upvotes: number;
        replies: Array<{ content: string }>;
        upvotedBy: string[];
      }>;
      assert.equal(posts.length, 1);
      assert.equal(posts[0].title, 'Choosing a React state library');
      assert.equal(posts[0].upvotes, 1);
      assert.equal(posts[0].replies[0].content, 'Compare the maintenance cost and ecosystem first.');
      assert.equal(posts[0].upvotedBy.length, 1);
      assert.equal(await CommunityPost.countDocuments({}), 1);
    });
  });

  describe('analytics', () => {
    it('returns only the authenticated learner’s persisted metrics and verified skills', async () => {
      const firstRegistration = await registerStudent('analytics-a@codeverse.test');
      const secondRegistration = await registerStudent('analytics-b@codeverse.test');
      const project = await Project.create({
        title: 'Analytics Test Project',
        slug: 'analytics-test-project',
        domainSlug: 'full-stack-development',
        category: 'Web',
        difficulty: 'Beginner',
        description: 'A project used to verify analytics.',
        problemStatement: 'Confirm personal progress is reflected.',
        estimatedTime: '4 hours',
        skills: ['Frontend'],
        technologies: ['React'],
        tags: ['Web'],
      });

      await User.updateOne(
        { email: 'analytics-a@codeverse.test' },
        {
          $set: {
            xp: 842,
            level: 4,
            streak: 3,
            completedProjects: [project._id],
            skills: [{ name: 'Frontend', score: 75 }],
          },
        }
      );

      const firstToken = firstRegistration.body.token as string;
      const secondToken = secondRegistration.body.token as string;
      const [summary, radar, otherSummary, unauthenticated] = await Promise.all([
        api('/api/analytics/summary', { token: firstToken }),
        api('/api/analytics/radar', { token: firstToken }),
        api('/api/analytics/summary', { token: secondToken }),
        api('/api/analytics/summary'),
      ]);

      assert.equal(summary.status, 200);
      assert.deepEqual(summary.body.summary, {
        totalXp: 842,
        level: 4,
        currentStreakDays: 3,
        projectsCompleted: 1,
        totalAvailableProjects: 1,
        completionRate: 100,
        weeklyActivity: [],
        weeklyActivityAvailable: false,
      });
      assert.deepEqual(radar.body.skills, [{ subject: 'Frontend', score: 75, fullMark: 100 }]);
      assert.equal((otherSummary.body.summary as { totalXp: number }).totalXp, 0);
      assert.equal((otherSummary.body.summary as { projectsCompleted: number }).projectsCompleted, 0);
      assert.equal(unauthenticated.status, 401);
    });
  });

  describe('student role restrictions', () => {
    it('forbids a student from reading the admin overview', async () => {
      await registerStudent();
      const token = await loginStudent();

      const response = await api('/api/admin/overview', { token });

      assert.equal(response.status, 403);
      assert.equal(errorCode(response.body), 'FORBIDDEN');
    });
  });

  describe('portfolio skills cannot be self-assigned', () => {
    it('rejects client-submitted skills with 422 and leaves stored skills untouched', async () => {
      await registerStudent();
      const token = await loginStudent();

      // Seed a legitimate, server-written skill.
      const user = await User.findOne({ email: 'phase-a@codeverse.test' });
      assert.ok(user);
      user.skills = [{ name: 'JavaScript', score: 40 }];
      await user.save();

      const attempt = await api('/api/portfolio/me', {
        method: 'PUT',
        token,
        body: {
          bio: 'Hacked bio',
          skills: [{ name: 'JavaScript', score: 100 }],
        },
      });

      assert.equal(attempt.status, 422);
      assert.equal(errorCode(attempt.body), 'FIELD_NOT_EDITABLE');

      const unchanged = await User.findOne({ email: 'phase-a@codeverse.test' });
      assert.equal(unchanged?.skills[0]?.score, 40);
      assert.equal(unchanged?.bio ?? '', '');
    });

    it('rejects other server-owned fields such as xp and role', async () => {
      await registerStudent();
      const token = await loginStudent();

      for (const field of ['xp', 'role', 'badges', 'streak']) {
        const attempt = await api('/api/portfolio/me', {
          method: 'PUT',
          token,
          body: { [field]: field === 'role' ? 'admin' : 9999 },
        });

        assert.equal(attempt.status, 422, `${field} must be rejected`);
        assert.equal(errorCode(attempt.body), 'FIELD_NOT_EDITABLE');
      }

      const user = await User.findOne({ email: 'phase-a@codeverse.test' });
      assert.equal(user?.role, 'student');
      assert.equal(user?.xp ?? 0, 0);
    });

    it('still allows editing the profile and keeps earned skills', async () => {
      await registerStudent();
      const token = await loginStudent();

      const user = await User.findOne({ email: 'phase-a@codeverse.test' });
      assert.ok(user);
      user.skills = [{ name: 'React', score: 55 }];
      await user.save();

      const update = await api('/api/portfolio/me', {
        method: 'PUT',
        token,
        body: {
          bio: 'Building small full-stack projects.',
          githubUrl: 'https://github.com/example',
          careerGoal: 'Backend engineer',
        },
      });

      assert.equal(update.status, 200);

      const updated = await User.findOne({ email: 'phase-a@codeverse.test' });
      assert.equal(updated?.bio, 'Building small full-stack projects.');
      assert.equal(updated?.careerGoal, 'Backend engineer');
      assert.equal(updated?.skills[0]?.score, 55);
      assert.equal(updated?.skills.length, 1);
    });

    it('rejects an unsafe portfolio URL', async () => {
      await registerStudent();
      const token = await loginStudent();

      const response = await api('/api/portfolio/me', {
        method: 'PUT',
        token,
        body: { portfolioWebsite: 'javascript:alert(1)' },
      });

      assert.equal(response.status, 422);
      assert.equal(errorCode(response.body), 'VALIDATION_ERROR');
    });
  });

  describe('public portfolio', () => {
    it('publishes the matching completed project fields without exposing email', async () => {
      await registerStudent('portfolio@codeverse.test');
      const user = await User.findOne({ email: 'portfolio@codeverse.test' });
      assert.ok(user?.username);
      const project = await Project.create({
        title: 'Public Portfolio Project',
        slug: 'public-portfolio-project',
        domainSlug: 'full-stack-development',
        category: 'Web',
        difficulty: 'Intermediate',
        description: 'A project description that appears on the portfolio.',
        problemStatement: 'Show verified learner work.',
        estimatedTime: '10 Hours',
        skills: ['React'],
        technologies: ['React'],
        tags: ['portfolio'],
      });
      user.completedProjects = [project._id];
      await user.save();

      const response = await api(`/api/portfolio/${user.username}`);
      assert.equal(response.status, 200);
      const portfolio = response.body.portfolio as {
        email?: string;
        showcaseProjects: Array<{
          description: string;
          estimatedTime: string;
        }>;
      };
      assert.equal(portfolio.email, undefined);
      assert.equal(
        portfolio.showcaseProjects[0].description,
        'A project description that appears on the portfolio.'
      );
      assert.equal(portfolio.showcaseProjects[0].estimatedTime, '10 Hours');
    });
  });

  describe('skill progression service', () => {
    it('increments a verified skill instead of accepting an absolute score', async () => {
      await registerStudent();
      const user = await User.findOne({ email: 'phase-a@codeverse.test' });
      assert.ok(user);

      const first = await recordVerifiedSkill(String(user._id), 'Node.js', 30);
      const second = await recordVerifiedSkill(String(user._id), 'node.js', 20);

      assert.deepEqual(first, { name: 'Node.js', score: 30 });
      assert.equal(second.score, 50);
      assert.equal((await User.findById(user._id))?.skills.length, 1);
    });

    it('caps a skill at 100 and refuses invalid increments', async () => {
      await registerStudent();
      const user = await User.findOne({ email: 'phase-a@codeverse.test' });
      assert.ok(user);

      await recordVerifiedSkill(String(user._id), 'TypeScript', MAX_SKILL_SCORE);
      const capped = await recordVerifiedSkill(
        String(user._id),
        'TypeScript',
        VERIFIED_TASK_SKILL_POINTS
      );
      assert.equal(capped.score, MAX_SKILL_SCORE);

      await assert.rejects(() => recordVerifiedSkill(String(user._id), 'TypeScript', 0));
      await assert.rejects(() => recordVerifiedSkill(String(user._id), '', 10));
      await assert.rejects(() => recordVerifiedSkill('not-an-object-id', 'TypeScript', 10));
    });
  });

  describe('AI blueprint without a configured provider', () => {
    it('returns an honest 503 and never a fabricated blueprint', async (t) => {
      // The suite must not depend on whether a real key is present in .env: this
      // test asserts the *not configured* branch specifically.
      t.mock.method(aiGateway, 'isConfigured', () => false);

      await registerStudent();
      const token = await loginStudent();

      const response = await api('/api/ai/project-blueprint', {
        method: 'POST',
        token,
        body: { projectId: BLUEPRINT_PROJECT_ID },
      });

      assert.equal(response.status, 503);
      assert.equal(errorCode(response.body), 'AI_UNAVAILABLE');
      assert.equal(response.body.blueprint, undefined);
      assert.match(
        (response.body.error as { message: string }).message,
        /no blueprint was generated/i
      );
    });

    it('rejects a malformed blueprint request with 422', async () => {
      await registerStudent();
      const token = await loginStudent();

      const response = await api('/api/ai/project-blueprint', {
        method: 'POST',
        token,
        body: {},
      });

      assert.equal(response.status, 422);
      assert.equal(errorCode(response.body), 'VALIDATION_ERROR');
    });

    it('rejects an unauthenticated blueprint request with 401', async () => {
      const response = await api('/api/ai/project-blueprint', {
        method: 'POST',
        body: { projectId: BLUEPRINT_PROJECT_ID },
      });

      assert.equal(response.status, 401);
    });
  });

  describe('API surface', () => {
    it('answers unknown routes with a structured 404', async () => {
      const response = await api('/api/definitely-not-a-route');

      assert.equal(response.status, 404);
      assert.equal(errorCode(response.body), 'NOT_FOUND');
    });

    it('reports health for the connected test database', async () => {
      const response = await api('/api/health');

      assert.equal(response.status, 200);
      assert.equal(response.body.status, 'ok');
    });
  });
});
