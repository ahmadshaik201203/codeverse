/**
 * Domain route authorization boundary.
 *
 * Runs against the real Express app and an *isolated* database whose name must
 * end in `_test`; it is dropped between tests. Development and production data
 * (`codeverse` on Atlas) is never referenced or written.
 *
 * Command: npm test (from `server/`)
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { Domain } from '../models/Domain';
import { resetRateLimits } from '../middleware/rateLimit';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_domains_test';
const TEST_URI = process.env.TEST_MONGODB_URI?.trim() || DEFAULT_TEST_URI;
const TEST_DB_NAME = new URL(TEST_URI.replace('mongodb://', 'http://')).pathname.replace(/^\//, '');

if (!TEST_DB_NAME.endsWith('_test')) {
  throw new Error(
    `Refusing to run: test database "${TEST_DB_NAME}" must end with "_test". Set TEST_MONGODB_URI to an isolated database.`
  );
}

/** The public allowlist: exactly what a signed-out visitor may see. */
const PUBLIC_FIELDS = [
  'careerRoles',
  'category',
  'description',
  'difficulty',
  'icon',
  'name',
  'skills',
  'slug',
  'technologies',
];

/** Fields that must never reach a public payload. */
const FORBIDDEN_FIELDS = ['_id', '__v', 'createdAt', 'updatedAt', 'owner', 'createdBy'];

let server: Server;
let baseUrl: string;

interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}

const api = async (path: string, token?: string): Promise<ApiResponse> => {
  const response = await fetch(`${baseUrl}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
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

const seedDomain = () =>
  Domain.create({
    name: 'Cybersecurity',
    slug: 'cybersecurity',
    description: 'Network defense, secure systems & threat detection',
    category: 'Infrastructure',
    icon: 'ShieldCheck',
    skills: ['Network Security', 'Threat Detection'],
    technologies: ['Wireshark', 'Nmap'],
    difficulty: 'Beginner',
    careerRoles: ['Security Analyst', 'SOC Analyst'],
  });

describe('Public domain routes', () => {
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
  });

  describe('GET /api/domains/:slug', () => {
    it('is readable without any authentication', async () => {
      await seedDomain();

      const response = await api('/api/domains/cybersecurity');

      assert.equal(response.status, 200);
      assert.ok(response.body.domain, 'the payload is wrapped in a domain key');
    });

    it('returns exactly the approved public fields', async () => {
      await seedDomain();

      const response = await api('/api/domains/cybersecurity');
      const domain = response.body.domain as Record<string, unknown>;

      assert.deepEqual(Object.keys(domain).sort(), PUBLIC_FIELDS);

      assert.equal(domain.name, 'Cybersecurity');
      assert.equal(domain.slug, 'cybersecurity');
      assert.equal(domain.category, 'Infrastructure');
      assert.equal(domain.difficulty, 'Beginner');
      assert.deepEqual(domain.skills, ['Network Security', 'Threat Detection']);
      assert.deepEqual(domain.technologies, ['Wireshark', 'Nmap']);
      assert.deepEqual(domain.careerRoles, ['Security Analyst', 'SOC Analyst']);
    });

    it('never exposes ids, schema internals or timestamps', async () => {
      await seedDomain();

      const response = await api('/api/domains/cybersecurity');
      const domain = response.body.domain as Record<string, unknown>;
      const serialized = JSON.stringify(response.body);

      for (const field of FORBIDDEN_FIELDS) {
        assert.equal(domain[field], undefined, `${field} must not be in the public payload`);
        assert.ok(
          !serialized.includes(`"${field}"`),
          `${field} must not be serialized anywhere in the response`
        );
      }

      // A Mongo object id leaking as a value would look like a 24-character hex string.
      assert.ok(
        !/"slug":\s*"[0-9a-f]{24}"/.test(serialized),
        'no object id may be serialized as the slug'
      );
    });

    it('normalizes slug casing so an upper-case request still resolves', async () => {
      await seedDomain();

      const response = await api('/api/domains/CYBERSECURITY');

      assert.equal(response.status, 200);
      assert.equal((response.body.domain as { slug: string }).slug, 'cybersecurity');
    });

    it('answers an unknown slug with a real 404 and no domain body', async () => {
      await seedDomain();

      const response = await api('/api/domains/definitely-not-a-domain');

      assert.equal(response.status, 404);
      assert.equal(response.body.domain, undefined);
      assert.match(String(response.body.message), /Domain not found/i);
    });
  });

  describe('authenticated domain routes', () => {
    it('keeps the domain catalogue behind authentication', async () => {
      await seedDomain();

      const response = await api('/api/domains');

      assert.equal(response.status, 401);
      assert.equal(errorCode(response.body), 'UNAUTHORIZED');
      assert.equal(response.body.domains, undefined, 'no catalogue may be returned anonymously');
    });

    it('keeps a domain project listing behind authentication', async () => {
      await seedDomain();

      const response = await api('/api/domains/cybersecurity/projects');

      assert.equal(response.status, 401);
      assert.equal(errorCode(response.body), 'UNAUTHORIZED');
      assert.equal(response.body.projects, undefined, 'no projects may be returned anonymously');
    });
  });

  describe('learner-only sibling routes', () => {
    it('rejects anonymous blueprint, progress and bookmark requests with 401', async () => {
      const projectId = '64b7f0c2f1a2b3c4d5e6f7a8';

      const blueprint = await fetch(`${baseUrl}/api/ai/project-blueprint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId }),
      });
      const progress = await api('/api/progress/me');
      const bookmarks = await api('/api/resources/bookmarks');

      assert.equal(blueprint.status, 401);
      assert.equal(progress.status, 401);
      assert.equal(bookmarks.status, 401);
    });
  });
});
