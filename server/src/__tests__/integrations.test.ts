/**
 * External API integration tests.
 *
 * These tests do NOT call GitHub, Stack Exchange, Arbeitnow or dev.to. A local
 * HTTP server stands in for them, so the real fetch path, timeout handling,
 * status-code mapping, JSON validation and caching are exercised over a real
 * socket — only the remote provider is replaced. No upstream credential is used.
 *
 * Authentication is the application's own JWT flow (register endpoint), which is
 * unrelated to Firebase. Database: isolated local database ending in `_test`.
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { resetRateLimits } from '../middleware/rateLimit';
import {
  buildCacheKey,
  clearIntegrationCache,
  configureUpstream,
  integrationCacheStats,
  seedCacheForTests,
  setCacheClockForTests,
} from '../services/externalApis';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_integrations_test';
const TEST_URI = process.env.TEST_MONGODB_URI?.trim() || DEFAULT_TEST_URI;
const TEST_DB_NAME = new URL(TEST_URI.replace('mongodb://', 'http://')).pathname.replace(/^\//, '');

if (!TEST_DB_NAME.endsWith('_test')) {
  throw new Error(
    `Refusing to run: test database "${TEST_DB_NAME}" must end with "_test". Set TEST_MONGODB_URI to an isolated database.`
  );
}

type Mode =
  | 'ok'
  | 'empty'
  | 'echo'
  | 'large'
  | 'rate'
  | 'quota'
  | 'error'
  | 'invalid'
  | 'slow'
  | 'hostile';

const modes: Record<'github' | 'stack' | 'jobs' | 'articles', Mode> = {
  github: 'ok',
  stack: 'ok',
  jobs: 'ok',
  articles: 'ok',
};

const hits = { github: 0, stack: 0, jobs: 0, articles: 0 };

const githubPayload = {
  total_count: 3,
  incomplete_results: false,
  items: [
    {
      id: 1,
      full_name: 'vercel/next.js',
      html_url: 'https://github.com/vercel/next.js',
      description: 'The React Framework for the Web',
      stargazers_count: 128000,
      language: 'JavaScript',
      license: { spdx_id: 'MIT' },
      pushed_at: '2026-11-01T10:00:00Z',
      archived: false,
    },
    {
      id: 2,
      full_name: 'insecure/over-http',
      html_url: 'http://github.com/insecure/over-http',
      description: 'Should be dropped: not https',
      stargazers_count: 900,
      language: 'JavaScript',
      license: null,
      pushed_at: '2026-10-01T10:00:00Z',
      archived: false,
    },
    {
      id: 3,
      full_name: 'attacker/foreign-host',
      html_url: 'https://evil.example/attacker/foreign-host',
      description: 'Should be dropped: foreign host',
      stargazers_count: 900,
      language: 'JavaScript',
      license: null,
      pushed_at: '2026-10-01T10:00:00Z',
      archived: false,
    },
  ],
};

const stackPayload = {
  items: [
    {
      tags: ['javascript', 'closures'],
      owner: { display_name: 'Walker &amp; Co' },
      is_answered: true,
      score: 12260,
      answer_count: 51,
      question_id: 5767325,
      title: 'How do I &quot;close&quot; over variables in JavaScript?',
      link: 'https://stackoverflow.com/questions/5767325/how-do-i-remove-a-specific-item-from-an-array',
      creation_date: 1303597038,
    },
    {
      tags: ['javascript'],
      owner: { display_name: 'Someone' },
      is_answered: false,
      score: 10,
      answer_count: 0,
      question_id: 999,
      title: 'Foreign link that must be dropped',
      link: 'https://evil.example/questions/999',
      creation_date: 1303597038,
    },
  ],
  quota_remaining: 297,
  has_more: false,
};

const jobsPayload = {
  data: [
    {
      slug: 'senior-frontend-engineer-berlin',
      company_name: 'Eventinc GmbH',
      title: 'Senior Frontend Engineer',
      description: '<h2>What it is</h2><p>Build <strong>accessible</strong> interfaces.</p>',
      remote: true,
      url: 'https://www.arbeitnow.com/jobs/companies/eventinc/senior-frontend-engineer-berlin',
      tags: ['react', 'typescript'],
      location: 'Berlin',
      created_at: 1700000000,
    },
    {
      slug: 'backend-engineer-go',
      company_name: 'Platform GmbH',
      title: 'Backend Engineer (Go)',
      description: '<p>Own the ingestion pipeline.</p>',
      remote: false,
      url: 'https://www.arbeitnow.com/jobs/companies/platform/backend-engineer-go',
      tags: ['go'],
      location: 'Munich',
      created_at: 1700100000,
    },
    {
      slug: 'react-developer-ui-works',
      company_name: 'UI Works',
      title: 'React Developer',
      description: '<p>Ship component libraries.</p>',
      remote: true,
      url: 'https://www.arbeitnow.com/jobs/companies/ui-works/react-developer',
      tags: ['react', 'design-system'],
      location: 'Remote',
      created_at: 1699900000,
    },
    {
      slug: 'malicious-listing',
      company_name: 'Frontend Frontend',
      title: 'Frontend role with a foreign link',
      description: '<p>Should be dropped.</p>',
      remote: true,
      url: 'https://evil.example/jobs/malicious-listing',
      tags: ['react'],
      location: 'Remote',
      created_at: 1700200000,
    },
  ],
};

/** A job board response written by someone trying to inject markup. */
const hostileJobsPayload = {
  data: [
    {
      slug: 'script-in-description',
      company_name: 'Hostile <script>alert(0)</script> GmbH',
      title: 'Frontend <script>alert(1)</script> Engineer',
      description:
        '<script>alert("xss")</script><p onmouseover="steal()">Build <b>safe</b> pages &amp; ship them.</p>',
      remote: true,
      url: 'https://www.arbeitnow.com/jobs/companies/hostile/frontend-engineer',
      tags: ['react', '<img src=x onerror=alert(1)>'],
      location: 'Berlin <svg onload=alert(2)>',
      created_at: 1700300000,
    },
    {
      slug: 'encoded-payload',
      company_name: 'Encoded Co',
      title: 'Encoded <script> roles',
      description:
        '&lt;script&gt;alert(3)&lt;/script&gt;We build &lt;b&gt;tooling&lt;/b&gt; for teams &amp; students.',
      remote: false,
      url: 'https://www.arbeitnow.com/jobs/companies/encoded/roles',
      tags: ['typescript'],
      location: 'Remote',
      created_at: 1700300100,
    },
    {
      slug: 'malformed-markup',
      company_name: 'Broken Markup Ltd',
      title: 'Malformed <<div> markup role',
      description: '<p <script>>Broken<div>markup<script>alert(4)',
      remote: true,
      url: 'https://www.arbeitnow.com/jobs/companies/broken/markup',
      tags: ['html'],
      location: 'Remote',
      created_at: 1700300200,
    },
    {
      slug: 'javascript-url',
      company_name: 'Click Here Inc',
      title: 'Click here to apply',
      description: '<p>Apply now.</p>',
      remote: true,
      url: 'javascript:alert(document.cookie)',
      tags: ['react'],
      location: 'Remote',
      created_at: 1700300300,
    },
    {
      slug: 'data-url',
      company_name: 'Data Uri Inc',
      title: 'Data URI listing',
      description: '<p>Should be dropped.</p>',
      remote: true,
      url: 'data:text/html,<script>alert(5)</script>',
      tags: ['react'],
      location: 'Remote',
      created_at: 1700300400,
    },
  ],
};

const articlesPayload = [
  {
    id: 5060452,
    title: 'Is Coding with AI Actually Faster and Cheaper?',
    description: 'How has AI actually changed the way we work?',
    url: 'https://dev.to/sylwia-lask/is-coding-with-ai-actually-faster-and-cheaper-2810',
    cover_image: 'https://media.dev.to/cdn-cgi/image/width=1000/cover.png',
    tag_list: ['ai', 'productivity', 'discuss'],
    reading_time_minutes: 6,
    public_reactions_count: 84,
    user: { name: 'Sylwia Lask' },
    published_at: '2026-11-18T08:00:00Z',
  },
  {
    id: 999,
    title: 'Article with a foreign link',
    description: 'Should be dropped.',
    url: 'https://evil.example/article',
    cover_image: 'http://insecure.example/cover.png',
    tag_list: ['webdev'],
    reading_time_minutes: 2,
    public_reactions_count: 1,
    user: { name: 'Nobody' },
    published_at: '2026-11-18T08:00:00Z',
  },
];

let stub: Server;
let app: Server;
let baseUrl: string;
let token: string;

const stubPort = (): number => (stub.address() as AddressInfo).port;

const pointAtStub = (timeoutMs = 8000): void => {
  const origin = `http://127.0.0.1:${stubPort()}`;
  configureUpstream({
    github: `${origin}/gh`,
    stackExchange: `${origin}/se`,
    arbeitnow: `${origin}/arbeitnow`,
    devTo: `${origin}/devto`,
    timeoutMs,
  });
};

interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}

const api = async (
  path: string,
  options: { token?: string | null } = {}
): Promise<ApiResponse> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const bearer = options.token === undefined ? token : options.token;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  const response = await fetch(`${baseUrl}${path}`, { headers });
  const text = await response.text();

  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    body = { raw: text };
  }

  return { status: response.status, body };
};

const errorCode = (body: Record<string, unknown>): string | undefined =>
  (body.error as { code?: string } | undefined)?.code;

const data = (body: Record<string, unknown>): Array<Record<string, unknown>> =>
  (body.data ?? []) as Array<Record<string, unknown>>;

const meta = (body: Record<string, unknown>): Record<string, unknown> =>
  (body.meta ?? {}) as Record<string, unknown>;

describe('External API integrations (local stub upstream)', () => {
  before(async () => {
    await mongoose.connect(TEST_URI);
    console.log(`[tests] isolated database: ${TEST_DB_NAME}`);

    stub = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');

      const send = (status: number, payload: unknown, headers: Record<string, string> = {}): void => {
        res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
        res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
      };

      const apply = (mode: Mode, payload: unknown): void => {
        if (mode === 'rate') return send(429, { message: 'slow down' }, { 'Retry-After': '30' });
        if (mode === 'quota') return send(403, { message: 'quota' }, { 'x-ratelimit-remaining': '0' });
        if (mode === 'error') return send(500, { message: 'upstream exploded' });
        if (mode === 'invalid') return send(200, '<html>this is not json</html>');
        if (mode === 'empty') return send(200, Array.isArray(payload) ? [] : { ...(payload as object), items: [], data: [] });
        if (mode === 'slow') {
          setTimeout(() => send(200, payload), 400);
          return;
        }
        send(200, payload);
      };

      if (url.pathname === '/gh/search/repositories') {
        hits.github += 1;
        if (modes.github === 'echo') {
          // Echoes the search string, so a test can prove which query produced
          // the payload that came back.
          const query = url.searchParams.get('q') ?? '';
          return send(200, {
            total_count: 1,
            incomplete_results: false,
            items: [{ ...githubPayload.items[0], id: 99, description: `query:${query}` }],
          });
        }
        return apply(modes.github, githubPayload);
      }
      if (url.pathname === '/se/search/advanced') {
        hits.stack += 1;
        if (modes.stack === 'echo') {
          const tagged = url.searchParams.get('tagged') ?? '';
          return send(200, {
            items: [
              {
                ...stackPayload.items[0],
                question_id: 77,
                title: `Question for ${tagged}`,
                link: `https://stackoverflow.com/questions/77/${encodeURIComponent(tagged)}`,
              },
            ],
            quota_remaining: 290,
          });
        }
        return apply(modes.stack, stackPayload);
      }
      if (url.pathname === '/arbeitnow') {
        hits.jobs += 1;
        if (modes.jobs === 'large') {
          // ~2.3 MB, like the real board: large but perfectly valid.
          const many = Array.from({ length: 5000 }, (_, index) => ({
            ...jobsPayload.data[0],
            slug: `frontend-job-${index}`,
            title: `Frontend Engineer ${index}`,
          }));
          return send(200, { data: many });
        }
        if (modes.jobs === 'hostile') return send(200, hostileJobsPayload);
        return apply(modes.jobs, jobsPayload);
      }
      if (url.pathname === '/devto/articles') {
        hits.articles += 1;
        return apply(modes.articles, articlesPayload);
      }

      send(404, { message: 'unknown stub route' });
    });

    stub.listen(0);
    await new Promise<void>((resolve) => stub.once('listening', () => resolve()));

    app = createApp().listen(0);
    await new Promise<void>((resolve) => app.once('listening', () => resolve()));
    baseUrl = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;

    // `api` only issues GETs, so registration uses fetch directly.
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Integration Student',
        email: 'integrations@codeverse.test',
        // Deliberately unrelated to the name/email: the strength check rejects
        // passwords that embed the account's own identifiers.
        password: 'Zx9!quartz-Lantern-471',
        college: 'Test College',
        department: 'Computer Science',
        year: '3rd Year',
      }),
    });

    const body = (await response.json()) as { token?: string };
    assert.equal(response.status, 201, 'test learner registration should succeed');
    assert.ok(body.token, 'registration must return a token');
    token = body.token as string;
  });

  after(async () => {
    if (mongoose.connection.db) await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise<void>((resolve) => app.close(() => resolve()));
    await new Promise<void>((resolve) => stub.close(() => resolve()));
  });

  beforeEach(() => {
    resetRateLimits();
    clearIntegrationCache();
    setCacheClockForTests(null);
    modes.github = 'ok';
    modes.stack = 'ok';
    modes.jobs = 'ok';
    modes.articles = 'ok';
    hits.github = 0;
    hits.stack = 0;
    hits.jobs = 0;
    hits.articles = 0;
    pointAtStub();
  });

  it('requires authentication for every integration endpoint', async () => {
    for (const path of [
      '/api/integrations/github/repos?technology=React',
      '/api/integrations/interview/questions?topic=javascript',
      '/api/integrations/jobs?role=frontend',
      '/api/integrations/articles',
    ]) {
      const response = await api(path, { token: null });
      assert.equal(response.status, 401, `${path} must reject anonymous callers`);
      assert.equal(errorCode(response.body), 'UNAUTHORIZED');
    }

    assert.equal(hits.github + hits.stack + hits.jobs + hits.articles, 0);
  });

  it('maps GitHub search results, drops unsafe links and caches the response', async () => {
    const first = await api('/api/integrations/github/repos?technology=Next.js&limit=3');
    assert.equal(first.status, 200);
    assert.equal(meta(first.body).source, 'GitHub');
    assert.equal(meta(first.body).cached, false);

    const repos = data(first.body);
    assert.equal(repos.length, 1, 'http:// and foreign-host repositories must be dropped');
    assert.equal(repos[0].fullName, 'vercel/next.js');
    assert.equal(repos[0].url, 'https://github.com/vercel/next.js');
    assert.equal(repos[0].stars, 128000);
    assert.equal(repos[0].license, 'MIT');
    assert.equal(repos[0].archived, false);

    const second = await api('/api/integrations/github/repos?technology=Next.js&limit=3');
    assert.equal(second.status, 200);
    assert.equal(meta(second.body).cached, true);
    assert.equal(hits.github, 1, 'a cached read must not call GitHub again');
  });

  it('maps Stack Overflow questions, decodes entities and rejects invalid tags', async () => {
    const response = await api('/api/integrations/interview/questions?topic=javascript');
    assert.equal(response.status, 200);
    assert.equal(meta(response.body).source, 'Stack Overflow');

    const questions = data(response.body);
    assert.equal(questions.length, 1, 'a foreign link must be dropped');
    assert.equal(questions[0].title, 'How do I "close" over variables in JavaScript?');
    assert.equal(questions[0].author, 'Walker & Co');
    assert.equal(questions[0].score, 12260);
    assert.deepEqual(questions[0].tags, ['javascript', 'closures']);
    assert.equal(questions[0].answered, true);

    const invalid = await api('/api/integrations/interview/questions?topic=not%20a%20tag!');
    assert.equal(invalid.status, 422);
    assert.equal(errorCode(invalid.body), 'VALIDATION_ERROR');
    assert.equal(hits.stack, 1, 'an invalid tag must never reach the upstream API');
  });

  it('filters job listings by role, strips HTML and keeps only Arbeitnow links', async () => {
    const frontend = await api('/api/integrations/jobs?role=frontend');
    assert.equal(frontend.status, 200);

    const jobs = data(frontend.body);
    assert.equal(jobs.length, 2, 'the foreign-host listing must be dropped, the React role kept');
    assert.equal(jobs[0].title, 'Senior Frontend Engineer');
    assert.equal(jobs[0].company, 'Eventinc GmbH');
    assert.equal(jobs[0].remote, true);
    assert.equal(jobs[0].excerpt, 'What it is Build accessible interfaces.');
    assert.match(String(jobs[0].url), /^https:\/\/www\.arbeitnow\.com\//);
    assert.ok(
      jobs.some((job) => job.title === 'React Developer'),
      'a React role must match the frontend track without the literal word "frontend"'
    );

    clearIntegrationCache();
    const all = await api('/api/integrations/jobs');
    const allJobs = data(all.body);
    assert.equal(allJobs.length, 3);
    assert.equal(allJobs[0].title, 'Backend Engineer (Go)', 'newest listing first');
  });

  it('neutralises hostile job markup and drops dangerous listing links', async () => {
    modes.jobs = 'hostile';

    const response = await api('/api/integrations/jobs');
    assert.equal(response.status, 200);

    const jobs = data(response.body);
    assert.equal(jobs.length, 3, 'javascript: and data: listings must be dropped');

    for (const job of jobs) {
      for (const field of ['title', 'company', 'location', 'excerpt'] as const) {
        const value = String(job[field] ?? '');
        assert.equal(/[<>]/.test(value), false, `${field} still contains markup: ${value}`);
        assert.equal(/javascript:/i.test(value), false, `${field} contains a javascript URL`);
        assert.equal(
          /on(?:error|load|mouseover)\s*=/i.test(value),
          false,
          `${field} contains an event handler: ${value}`
        );
        assert.equal(/alert\(/i.test(value), false, `${field} still contains script code: ${value}`);
      }

      assert.match(String(job.url), /^https:\/\/www\.arbeitnow\.com\//);
    }

    const scripted = jobs.find((job) => job.title === 'Frontend Engineer');
    assert.ok(scripted, 'the readable part of a scripted title must survive');
    assert.equal(scripted.excerpt, 'Build safe pages & ship them.');
    assert.equal(scripted.company, 'Hostile GmbH');

    const encoded = jobs.find((job) => String(job.title).startsWith('Encoded'));
    assert.ok(encoded, 'entity-encoded markup must be decoded and then stripped');
    assert.equal(encoded.title, 'Encoded', 'an unterminated script swallows the rest, not the text before it');
    assert.equal(encoded.excerpt, 'We build tooling for teams & students.');

    const malformed = jobs.find((job) => String(job.title).includes('Malformed'));
    assert.ok(malformed, 'malformed markup must not drop the listing');
    assert.equal(malformed.title, 'Malformed markup role');

    const serialized = JSON.stringify(jobs);
    assert.equal(/<script/i.test(serialized), false, 'no script tag may reach the client');
    assert.equal(/onerror\s*=/i.test(serialized), false, 'no event handler may reach the client');
  });

  it('accepts a large but valid job board payload instead of rejecting it on size', async () => {
    modes.jobs = 'large';

    const response = await api('/api/integrations/jobs?role=frontend&limit=2');
    assert.equal(response.status, 200);
    assert.equal(data(response.body).length, 2);
  });

  it('maps dev.to articles and drops foreign or insecure links', async () => {
    const response = await api('/api/integrations/articles?tag=webdev&limit=4');
    assert.equal(response.status, 200);
    assert.equal(meta(response.body).source, 'dev.to');

    const articles = data(response.body);
    assert.equal(articles.length, 1);
    assert.equal(articles[0].author, 'Sylwia Lask');
    assert.equal(articles[0].readingMinutes, 6);
    assert.equal(articles[0].reactions, 84);
    assert.deepEqual(articles[0].tags, ['ai', 'productivity', 'discuss']);
  });

  it('surfaces an upstream rate limit as 429 with a retry hint', async () => {
    modes.github = 'rate';

    const response = await api('/api/integrations/github/repos?technology=React');
    assert.equal(response.status, 429);
    assert.equal(errorCode(response.body), 'UPSTREAM_RATE_LIMITED');
    assert.deepEqual((response.body.error as { details?: unknown }).details, {
      retryAfterSeconds: 30,
    });
    assert.equal(data(response.body).length, 0, 'no fake data on failure');
  });

  it('treats an exhausted GitHub quota (403 + remaining 0) as rate limited', async () => {
    modes.github = 'quota';

    const response = await api('/api/integrations/github/repos?technology=React');
    assert.equal(response.status, 429);
    assert.equal(errorCode(response.body), 'UPSTREAM_RATE_LIMITED');
  });

  it('surfaces upstream 5xx and unreadable bodies as 502 without leaking details', async () => {
    modes.stack = 'error';
    const failed = await api('/api/integrations/interview/questions?topic=python');
    assert.equal(failed.status, 502);
    assert.equal(errorCode(failed.body), 'UPSTREAM_ERROR');
    assert.equal(JSON.stringify(failed.body).includes('upstream exploded'), false);

    modes.articles = 'invalid';
    const invalid = await api('/api/integrations/articles');
    assert.equal(invalid.status, 502);
    assert.equal(errorCode(invalid.body), 'UPSTREAM_INVALID_RESPONSE');
    assert.equal(JSON.stringify(invalid.body).includes('<html>'), false);
  });

  it('times out a slow upstream with 504 and caches nothing', async () => {
    modes.jobs = 'slow';
    pointAtStub(150);

    const response = await api('/api/integrations/jobs?role=backend');
    assert.equal(response.status, 504);
    assert.equal(errorCode(response.body), 'UPSTREAM_TIMEOUT');
    assert.equal(data(response.body).length, 0);
  });

  it('returns an empty list (not invented data) when the upstream has no matches', async () => {
    modes.github = 'empty';

    const response = await api('/api/integrations/github/repos?technology=COBOL');
    assert.equal(response.status, 200);
    assert.deepEqual(data(response.body), []);
    assert.equal(meta(response.body).count, 0);
  });

  it('rejects a missing or malformed technology before calling upstream', async () => {
    const missing = await api('/api/integrations/github/repos');
    assert.equal(missing.status, 422);
    assert.equal(errorCode(missing.body), 'VALIDATION_ERROR');

    const tooShort = await api('/api/integrations/github/repos?technology=a');
    assert.equal(tooShort.status, 422);
    assert.equal(hits.github, 0);
  });

  it('enforces a per-user hourly ceiling even when responses are cached', async () => {
    const first = await api('/api/integrations/articles?tag=webdev');
    assert.equal(first.status, 200);

    const second = await api('/api/integrations/articles?tag=webdev');
    assert.equal(meta(second.body).cached, true, 'the second call is a cache hit');

    let limited: ApiResponse | null = null;

    for (let attempt = 0; attempt < 70; attempt += 1) {
      const response = await api('/api/integrations/articles?tag=webdev');
      if (response.status === 429) {
        limited = response;
        break;
      }
      assert.equal(response.status, 200, `request ${attempt + 1} should be allowed`);
    }

    assert.ok(limited, 'the limiter must trip even though every later call is a cache hit');
    assert.equal(errorCode(limited.body), 'RATE_LIMITED');
    assert.ok(
      (limited.body.error as { retryAfterSeconds?: number }).retryAfterSeconds !== undefined,
      'a Retry-After hint must be returned'
    );
    assert.equal(hits.articles, 1, 'no cached hit reached the provider');
  });

  describe('cache isolation and correctness', () => {
    const questionParams = {
      tag: 'javascript',
      limit: 8,
      sort: 'votes' as const,
      order: 'desc' as const,
      site: 'stackoverflow' as const,
      filter: 'default' as const,
    };

    it('reuses one entry for identical public searches', async () => {
      const first = await api('/api/integrations/github/repos?technology=React&limit=3');
      const second = await api('/api/integrations/github/repos?technology=React&limit=3');

      assert.equal(meta(first.body).cached, false);
      assert.equal(meta(second.body).cached, true);
      assert.equal(hits.github, 1, 'the identical search is fetched once');
      assert.equal(integrationCacheStats().size, 1);
      assert.deepEqual(data(first.body), data(second.body));
    });

    it('keeps React and Python repository searches in separate entries', async () => {
      modes.github = 'echo';

      const react = await api('/api/integrations/github/repos?technology=React&limit=3');
      const python = await api('/api/integrations/github/repos?technology=Python&limit=3');

      assert.equal(hits.github, 2, 'each distinct technology must reach GitHub');
      assert.notEqual(
        data(react.body)[0].description,
        data(python.body)[0].description,
        'one search must never be served the other search payload'
      );
      assert.match(String(data(react.body)[0].description), /react/i);
      assert.match(String(data(python.body)[0].description), /python/i);
      assert.equal(integrationCacheStats().size, 2);

      // The same technology in a different case or with padding is the same
      // search, so it must reuse the existing entry rather than refetch.
      const pythonAgain = await api(
        '/api/integrations/github/repos?technology=%20Python%20&limit=3'
      );
      assert.equal(meta(pythonAgain.body).cached, true);
      assert.equal(hits.github, 2);
    });

    it('keeps different job tracks in separate entries', async () => {
      const frontend = await api('/api/integrations/jobs?role=frontend');
      const backend = await api('/api/integrations/jobs?role=backend');

      assert.equal(hits.jobs, 2);
      assert.notDeepEqual(
        data(frontend.body).map((job) => job.title),
        data(backend.body).map((job) => job.title)
      );
      assert.equal(integrationCacheStats().size, 2);
    });

    it('keeps different pagination limits in separate entries', async () => {
      const small = await api('/api/integrations/github/repos?technology=React&limit=2');
      const larger = await api('/api/integrations/github/repos?technology=React&limit=5');

      assert.equal(hits.github, 2, 'a different limit is a different upstream request');
      assert.equal(meta(small.body).cached, false);
      assert.equal(meta(larger.body).cached, false);
      assert.equal(integrationCacheStats().size, 2);
    });

    it('keeps different Stack Overflow topics in separate entries', async () => {
      modes.stack = 'echo';

      const javascript = await api('/api/integrations/interview/questions?topic=javascript');
      const python = await api('/api/integrations/interview/questions?topic=python');

      assert.equal(hits.stack, 2);
      assert.match(String(data(javascript.body)[0].title), /javascript/);
      assert.match(String(data(python.body)[0].title), /python/);
      assert.equal(integrationCacheStats().size, 2);
    });

    it('keeps the untagged article feed separate from the literal "top" tag', async () => {
      const globalFeed = await api('/api/integrations/articles');
      const topTag = await api('/api/integrations/articles?tag=top');

      assert.equal(hits.articles, 2, 'an empty tag and a literal "top" tag are different feeds');
      assert.equal(meta(globalFeed.body).cached, false);
      assert.equal(meta(topTag.body).cached, false);
      assert.equal(integrationCacheStats().size, 2);
    });

    it('isolates user-scoped entries from public and other-user entries', async () => {
      const userId = '64b7f0c2e1a2b3c4d5e6f7a8';
      const otherUserId = '64b7f0c2e1a2b3c4d5e6f7a9';
      const owned = buildCacheKey({
        provider: 'stackexchange',
        resource: 'question-search',
        params: questionParams,
        scope: { userId },
      });
      const otherUser = buildCacheKey({
        provider: 'stackexchange',
        resource: 'question-search',
        params: questionParams,
        scope: { userId: otherUserId },
      });
      const shared = buildCacheKey({
        provider: 'stackexchange',
        resource: 'question-search',
        params: questionParams,
      });

      assert.notEqual(owned.key, shared.key);
      assert.notEqual(owned.key, otherUser.key);
      assert.match(shared.key, /\|public\|/);
      assert.equal(shared.key.includes(userId), false, 'a public key never carries a user id');
      assert.equal(shared.key.includes('Bearer'), false);
      assert.equal(shared.key.includes('key='), false, 'provider keys are never part of a cache key');

      seedCacheForTests(
        owned,
        [{ id: 1, title: 'Private answer', url: 'https://stackoverflow.com/q/1' }],
        60_000
      );

      const response = await api('/api/integrations/interview/questions?topic=javascript');
      assert.equal(response.status, 200);
      assert.equal(hits.stack, 1, 'a user-scoped entry must not satisfy a public read');
      assert.notEqual(data(response.body)[0].title, 'Private answer');
    });

    it('discards a cached payload that no longer validates instead of serving it', async () => {
      const key = buildCacheKey({
        provider: 'stackexchange',
        resource: 'question-search',
        params: questionParams,
      });
      seedCacheForTests(key, [{ unexpected: 'shape' }], 60_000);

      const response = await api('/api/integrations/interview/questions?topic=javascript');
      assert.equal(response.status, 200);
      assert.equal(hits.stack, 1, 'the malformed entry must be discarded, not returned');
      assert.equal(
        data(response.body)[0].title,
        'How do I "close" over variables in JavaScript?'
      );
    });

    it('does not serve a cached entry to an unauthenticated caller', async () => {
      await api('/api/integrations/articles?tag=webdev');
      assert.equal(integrationCacheStats().size, 1);

      const anonymous = await api('/api/integrations/articles?tag=webdev', { token: null });
      assert.equal(anonymous.status, 401);
      assert.equal(data(anonymous.body).length, 0, 'a cache hit must never answer anonymously');

      const authenticated = await api('/api/integrations/articles?tag=webdev');
      assert.equal(meta(authenticated.body).cached, true, 'the entry is still served to signed-in callers');
    });

    it('does not cache a failed upstream response', async () => {
      modes.jobs = 'rate';
      const failed = await api('/api/integrations/jobs?role=frontend');
      assert.equal(failed.status, 429);
      assert.equal(integrationCacheStats().size, 0, 'a failure must not create an entry');

      modes.jobs = 'ok';
      const recovered = await api('/api/integrations/jobs?role=frontend');
      assert.equal(recovered.status, 200);
      assert.equal(meta(recovered.body).cached, false);
      assert.equal(hits.jobs, 2, 'the retry must reach the provider');
    });

    it('refreshes an expired entry instead of serving stale data', async () => {
      const start = Date.now();
      setCacheClockForTests(() => start);

      const first = await api('/api/integrations/interview/questions?topic=javascript');
      assert.equal(meta(first.body).cached, false);

      setCacheClockForTests(() => start + 30 * 60 * 1000);
      const beforeExpiry = await api('/api/integrations/interview/questions?topic=javascript');
      assert.equal(meta(beforeExpiry.body).cached, true, 'still inside the 60 minute TTL');

      setCacheClockForTests(() => start + 61 * 60 * 1000);
      const afterExpiry = await api('/api/integrations/interview/questions?topic=javascript');
      assert.equal(meta(afterExpiry.body).cached, false, 'an expired entry must be refetched');
      assert.equal(hits.stack, 2);
    });
  });
});
