/**
 * Server-side integrations with public developer APIs.
 *
 * Everything here runs inside the API server: the browser never calls GitHub,
 * Stack Exchange, Arbeitnow or dev.to directly, and no third-party credential
 * reaches the client. Every provider payload is narrowed field by field, links
 * are restricted to the provider's own https host, and a shared TTL cache keeps
 * upstream requests low enough for the anonymous quotas these APIs allow.
 */
import { env } from '../config/env';
import { AppError } from '../middleware/error';

export interface ExternalMeta {
  source: string;
  cached: boolean;
  fetchedAt: string;
  count: number;
}

export interface ExternalResult<T> {
  items: T[];
  meta: ExternalMeta;
}

/** Upstream failure carrying the HTTP status and machine code the API returns. */
export class ExternalApiError extends AppError {}

/* -------------------------------------------------------------------------- */
/* Upstream configuration                                                     */
/* -------------------------------------------------------------------------- */

interface UpstreamConfig {
  github: string;
  stackExchange: string;
  arbeitnow: string;
  devTo: string;
  timeoutMs: number;
}

const DEFAULT_UPSTREAM: UpstreamConfig = {
  github: 'https://api.github.com',
  stackExchange: 'https://api.stackexchange.com/2.3',
  arbeitnow: 'https://www.arbeitnow.com/api/job-board-api',
  devTo: 'https://dev.to/api',
  timeoutMs: env.externalApiTimeoutMs,
};

let upstream: UpstreamConfig = { ...DEFAULT_UPSTREAM };

/**
 * Test-only seam: points outbound calls at a local stub server. It is not
 * reachable from any HTTP route, so a client can never change where the server
 * sends requests.
 */
export const configureUpstream = (overrides: Partial<UpstreamConfig>): void => {
  upstream = { ...DEFAULT_UPSTREAM, ...overrides };
};

export const resetUpstream = (): void => {
  upstream = { ...DEFAULT_UPSTREAM };
};

/* -------------------------------------------------------------------------- */
/* Shared TTL cache                                                           */
/* -------------------------------------------------------------------------- */

type CacheProvider = 'github' | 'stackexchange' | 'arbeitnow' | 'devto';

/** Provider data is public; anything personalized must be scoped to a user. */
export type CacheScope = 'public' | { userId: string };

export interface CacheKeyParts {
  provider: CacheProvider;
  /** Resource type within the provider, e.g. `repository-search`. */
  resource: string;
  /** Every parameter that can change the returned response. */
  params: Record<string, string | number | boolean>;
  /** Defaults to `public` for non-personalized provider data. */
  scope?: CacheScope;
}

export interface CacheKey {
  key: string;
  scope: string;
}

/**
 * Bumped whenever a stored payload's shape or a provider's query construction
 * changes, so entries written by an older format can never be read as current.
 */
const CACHE_KEY_VERSION = 'v2';

/**
 * `encodeURIComponent` escapes every delimiter used by the key (`|`, `&`, `=`),
 * so a parameter value can never forge an extra segment and alias another
 * query. Keys therefore contain no ambiguous concatenation.
 */
const encodeSegment = (value: string): string => encodeURIComponent(value);

/**
 * Deterministic, unambiguous key: version | provider | resource | scope |
 * sorted params. Two different searches cannot produce the same key, while
 * identical public searches intentionally share one entry.
 */
export const buildCacheKey = ({
  provider,
  resource,
  params,
  scope = 'public',
}: CacheKeyParts): CacheKey => {
  const scopeLabel = scope === 'public' ? 'public' : `user:${scope.userId}`;
  const scopeSegment = scope === 'public' ? 'public' : `user:${encodeSegment(scope.userId)}`;
  const paramSegment = Object.keys(params)
    .sort()
    .map((name) => `${encodeSegment(name)}=${encodeSegment(String(params[name]))}`)
    .join('&');

  return {
    key: [CACHE_KEY_VERSION, provider, encodeSegment(resource), scopeSegment, paramSegment].join(
      '|'
    ),
    scope: scopeLabel,
  };
};

interface CacheEntry {
  value: unknown;
  expiresAt: number;
  scope: string;
}

const CACHE_LIMIT = 200;
const cache = new Map<string, CacheEntry>();

/** Injectable clock, so expiry can be tested without waiting an hour. */
let clock: () => number = () => Date.now();

export const setCacheClockForTests = (next: (() => number) | null): void => {
  clock = next ?? (() => Date.now());
};

type CacheValidator<T> = (value: unknown) => value is T;

/**
 * Returns only an unexpired entry from the same scope that still satisfies the
 * payload validator. Anything else is evicted and treated as a miss, so a
 * malformed or cross-scope object can never be served as a success response.
 */
const readCache = <T>(parts: CacheKey, isValid: CacheValidator<T>): T | undefined => {
  const entry = cache.get(parts.key);
  if (!entry) return undefined;

  if (entry.expiresAt <= clock()) {
    cache.delete(parts.key);
    return undefined;
  }

  if (entry.scope !== parts.scope || !isValid(entry.value)) {
    cache.delete(parts.key);
    return undefined;
  }

  return entry.value;
};

const writeCache = (parts: CacheKey, value: unknown, ttlMs: number): void => {
  if (cache.size >= CACHE_LIMIT) {
    for (const [existingKey, entry] of cache) {
      if (entry.expiresAt <= clock()) cache.delete(existingKey);
    }
    while (cache.size >= CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }
  cache.set(parts.key, { value, expiresAt: clock() + ttlMs, scope: parts.scope });
};

/** Test/maintenance hook. Does not reset the injected clock. */
export const clearIntegrationCache = (): void => cache.clear();

/** Observability for tests and debugging. Never exposes cached values. */
export const integrationCacheStats = (): { size: number; keys: string[] } => ({
  size: cache.size,
  keys: [...cache.keys()],
});

/**
 * Test-only seam: stores a raw value under an exact key so read-time validation
 * and scope isolation can be proven. Not reachable from any HTTP route.
 */
export const seedCacheForTests = (parts: CacheKey, value: unknown, ttlMs: number): void =>
  writeCache(parts, value, ttlMs);

/* -------------------------------------------------------------------------- */
/* Upstream fetch                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Upper bound on an upstream body, guarding against a runaway response. It sits
 * above the ~2.3 MB Arbeitnow job board, which is one legal document rather
 * than a page of results.
 */
const MAX_BODY_CHARS = 8_000_000;

const requestJson = async (
  url: string,
  headers: Record<string, string> = {}
): Promise<unknown> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), upstream.timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CodeVerse/1.0 (student learning platform)',
        ...headers,
      },
    });
  } catch (error) {
    if ((error as { name?: string }).name === 'AbortError') {
      throw new ExternalApiError(
        504,
        'UPSTREAM_TIMEOUT',
        'The external service took too long to respond. Please try again.'
      );
    }
    throw new ExternalApiError(
      503,
      'UPSTREAM_UNAVAILABLE',
      'The external service could not be reached right now. Please try again later.'
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 429) {
    const retryAfter = Number.parseInt(response.headers.get('retry-after') ?? '', 10);
    throw new ExternalApiError(
      429,
      'UPSTREAM_RATE_LIMITED',
      'The external service is rate limiting this server. Please try again in a few minutes.',
      Number.isFinite(retryAfter) ? { retryAfterSeconds: retryAfter } : undefined
    );
  }

  if (response.status === 401 || response.status === 403) {
    // GitHub reports an exhausted anonymous quota as 403 with remaining = 0.
    if (response.headers.get('x-ratelimit-remaining') === '0') {
      throw new ExternalApiError(
        429,
        'UPSTREAM_RATE_LIMITED',
        'The request quota for this external service is exhausted. It resets automatically.'
      );
    }
    throw new ExternalApiError(
      502,
      'UPSTREAM_AUTH_FAILED',
      'The external service rejected this server. An optional API token may be invalid.'
    );
  }

  if (!response.ok) {
    throw new ExternalApiError(
      502,
      'UPSTREAM_ERROR',
      'The external service returned an error. Please try again later.'
    );
  }

  const text = await response.text();
  if (text.length > MAX_BODY_CHARS) {
    throw new ExternalApiError(
      502,
      'UPSTREAM_INVALID_RESPONSE',
      'The external service returned an unexpectedly large response.'
    );
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ExternalApiError(
      502,
      'UPSTREAM_INVALID_RESPONSE',
      'The external service returned a response that could not be read.'
    );
  }
};

/* -------------------------------------------------------------------------- */
/* Narrowing helpers                                                          */
/* -------------------------------------------------------------------------- */

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

const asNumber = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const asStringList = (value: unknown, max: number): string[] =>
  asArray(value)
    .map((item) => asString(item).trim())
    .filter((item) => item.length > 0)
    .slice(0, max);

/** Only https URLs on the provider's own host are ever surfaced to the UI. */
const httpsUrl = (value: unknown, hosts: readonly string[] = []): string => {
  const raw = asString(value).trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return '';
    if (
      hosts.length > 0 &&
      !hosts.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
};

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
  '&nbsp;': ' ',
  '&#x2f;': '/',
  '&hellip;': '…',
  '&mdash;': '—',
  '&ndash;': '–',
};

const decodeEntities = (value: string): string =>
  value.replace(/&(?:[a-z]+|#\d+|#x[0-9a-f]+);/gi, (match) => ENTITIES[match.toLowerCase()] ?? ' ');

/** Strips markup and decodes entities so provider HTML never reaches the DOM. */
/**
 * Reduces external content to plain text.
 *
 * Tags are stripped both before and after entity decoding, repeated until the
 * string stops changing, so an encoded payload such as `&lt;script&gt;` cannot
 * come back as markup once decoded. Control characters are removed. The result
 * is always rendered as text, never as HTML, so no allowlist is needed — but
 * the output must not contain tags at all.
 */
/** Removes elements, their content, and every remaining tag. */
const stripMarkup = (value: string): string =>
  value
    // Script and style bodies are not text; drop them with their content.
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    // An unterminated script/style swallows the rest of the string.
    .replace(/<(script|style)\b[^>]*>[\s\S]*$/gi, ' ')
    // Comments go too, so their text cannot masquerade as content.
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    // Stray brackets left by malformed markup (e.g. `<p <script>>`) are dropped
    // so the output can never contain a tag fragment.
    .replace(/[<>]/g, ' ');

export const toPlainText = (value: unknown, max = 400): string => {
  let text = asString(value);

  for (let pass = 0; pass < 3; pass += 1) {
    const stripped = stripMarkup(decodeEntities(text));
    if (stripped === text) break;
    text = stripped;
  }

  return text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
};

const isoFromUnixSeconds = (value: unknown): string => {
  const seconds = asNumber(value);
  if (seconds <= 0) return '';
  const date = new Date(seconds * 1000);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
};

const isoFromDateString = (value: unknown): string => {
  const raw = asString(value).trim();
  if (!raw) return '';
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
};

/* -------------------------------------------------------------------------- */
/* GitHub — public repository references for a project's technology           */
/* -------------------------------------------------------------------------- */

export interface GithubReference {
  id: string;
  fullName: string;
  url: string;
  description: string;
  stars: number;
  language: string;
  license: string;
  pushedAt: string;
  archived: boolean;
}

const GITHUB_TTL_MS = 15 * 60 * 1000;

const mapGithubItem = (raw: unknown): GithubReference | null => {
  const item = asRecord(raw);
  if (!item) return null;

  const url = httpsUrl(item.html_url, ['github.com']);
  const fullName = asString(item.full_name);
  if (!url || !fullName) return null;

  const license = asRecord(item.license);

  return {
    id: String(item.id ?? fullName),
    fullName,
    url,
    description: toPlainText(item.description, 240),
    stars: asNumber(item.stargazers_count),
    language: asString(item.language),
    license: asString(license?.spdx_id),
    pushedAt: isoFromDateString(item.pushed_at),
    archived: item.archived === true,
  };
};

/** Single source of truth for the search shape: used by the URL and the key. */
const GITHUB_SEARCH = {
  sort: 'stars',
  order: 'desc',
  minStars: 50,
  searchFields: 'name,description,topics',
} as const;

const isGithubList = (value: unknown): value is GithubReference[] =>
  Array.isArray(value) &&
  value.every((item) => {
    const record = asRecord(item);
    return (
      record !== null &&
      typeof record.fullName === 'string' &&
      typeof record.url === 'string' &&
      record.url.startsWith('https://') &&
      typeof record.stars === 'number'
    );
  });

/**
 * Public repository search for a technology name. No token, scope or user
 * authorisation is involved: only what an anonymous visitor can already see on
 * github.com is returned.
 */
export const getGithubReferences = async (
  technology: string,
  limit: number
): Promise<ExternalResult<GithubReference>> => {
  // The canonical form is used for BOTH the key and the request, so two
  // spellings can never share an entry while querying the provider differently.
  const technologyName = technology.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, 40);

  const cacheKey = buildCacheKey({
    provider: 'github',
    resource: 'repository-search',
    params: {
      technology: technologyName,
      limit,
      sort: GITHUB_SEARCH.sort,
      order: GITHUB_SEARCH.order,
      minStars: GITHUB_SEARCH.minStars,
      searchFields: GITHUB_SEARCH.searchFields,
      includeForks: false,
      includeArchived: false,
    },
  });

  const cached = readCache(cacheKey, isGithubList);
  if (cached) {
    return {
      items: cached,
      meta: { source: 'GitHub', cached: true, fetchedAt: new Date().toISOString(), count: cached.length },
    };
  }

  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
  if (env.githubToken) headers.Authorization = `Bearer ${env.githubToken}`;

  const search = async (query: string): Promise<GithubReference[]> => {
    const url = `${upstream.github}/search/repositories?q=${encodeURIComponent(query)}&sort=${GITHUB_SEARCH.sort}&order=${GITHUB_SEARCH.order}&per_page=${limit}`;
    const payload = asRecord(await requestJson(url, headers));
    if (!payload || !Array.isArray(payload.items)) {
      throw new ExternalApiError(
        502,
        'UPSTREAM_INVALID_RESPONSE',
        'GitHub returned a response that could not be read.'
      );
    }
    return asArray(payload.items)
      .map(mapGithubItem)
      .filter((item): item is GithubReference => item !== null);
  };

  let items = await search(
    `"${technologyName}" in:${GITHUB_SEARCH.searchFields} stars:>=${GITHUB_SEARCH.minStars} fork:false archived:false`
  );

  // Names such as "C++" or "Next.js" can defeat quoted phrase search; retry once
  // with the alphanumeric form before concluding there is nothing to show.
  if (items.length === 0) {
    const simplified = technologyName.replace(/[^a-zA-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (simplified.length > 1 && simplified !== technologyName) {
      items = await search(
        `${simplified} in:description stars:>=${GITHUB_SEARCH.minStars} fork:false archived:false`
      );
    }
  }

  writeCache(cacheKey, items, GITHUB_TTL_MS);

  return {
    items,
    meta: { source: 'GitHub', cached: false, fetchedAt: new Date().toISOString(), count: items.length },
  };
};

/* -------------------------------------------------------------------------- */
/* Stack Exchange — interview practice questions                              */
/* -------------------------------------------------------------------------- */

export interface InterviewQuestion {
  id: number;
  title: string;
  url: string;
  score: number;
  answers: number;
  answered: boolean;
  tags: string[];
  author: string;
  askedAt: string;
}

const STACKEXCHANGE_TTL_MS = 60 * 60 * 1000;
const TAG_PATTERN = /^[a-z0-9+#.\-]{1,32}$/i;

/** Stack Overflow tags are lowercase words with a small punctuation set. */
export const isAllowedStackTag = (tag: string): boolean => TAG_PATTERN.test(tag);

/** Single source of truth for the search shape: used by the URL and the key. */
const STACK_SEARCH = {
  sort: 'votes',
  order: 'desc',
  site: 'stackoverflow',
  filter: 'default',
} as const;

const isQuestionList = (value: unknown): value is InterviewQuestion[] =>
  Array.isArray(value) &&
  value.every((item) => {
    const record = asRecord(item);
    return (
      record !== null &&
      typeof record.id === 'number' &&
      typeof record.title === 'string' &&
      typeof record.url === 'string' &&
      record.url.startsWith('https://')
    );
  });

export const getInterviewQuestions = async (
  tag: string,
  limit: number
): Promise<ExternalResult<InterviewQuestion>> => {
  const normalizedTag = tag.trim().toLowerCase();
  if (!isAllowedStackTag(normalizedTag)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'That practice topic is not a valid Stack Overflow tag.');
  }

  const cacheKey = buildCacheKey({
    provider: 'stackexchange',
    resource: 'question-search',
    params: {
      tag: normalizedTag,
      limit,
      sort: STACK_SEARCH.sort,
      order: STACK_SEARCH.order,
      site: STACK_SEARCH.site,
      filter: STACK_SEARCH.filter,
    },
  });

  const cached = readCache(cacheKey, isQuestionList);
  if (cached) {
    return {
      items: cached,
      meta: { source: 'Stack Overflow', cached: true, fetchedAt: new Date().toISOString(), count: cached.length },
    };
  }

  const params = new URLSearchParams({
    order: STACK_SEARCH.order,
    sort: STACK_SEARCH.sort,
    tagged: normalizedTag,
    site: STACK_SEARCH.site,
    pagesize: String(limit),
    filter: STACK_SEARCH.filter,
  });
  if (env.stackExchangeKey) params.set('key', env.stackExchangeKey);

  const payload = asRecord(
    await requestJson(`${upstream.stackExchange}/search/advanced?${params.toString()}`)
  );
  if (!payload || !Array.isArray(payload.items)) {
    throw new ExternalApiError(
      502,
      'UPSTREAM_INVALID_RESPONSE',
      'Stack Exchange returned a response that could not be read.'
    );
  }
  if (payload.error_id !== undefined) {
    throw new ExternalApiError(
      429,
      'UPSTREAM_RATE_LIMITED',
      'Stack Exchange refused the request, usually because of its daily quota. Please try again later.'
    );
  }

  const items = asArray(payload.items)
    .map((raw): InterviewQuestion | null => {
      const item = asRecord(raw);
      if (!item) return null;

      const url = httpsUrl(item.link, ['stackoverflow.com', 'stackexchange.com']);
      const title = toPlainText(item.title, 180);
      if (!url || !title) return null;

      const owner = asRecord(item.owner);

      return {
        id: asNumber(item.question_id),
        title,
        url,
        score: asNumber(item.score),
        answers: asNumber(item.answer_count),
        answered: item.is_answered === true,
        tags: asStringList(item.tags, 4),
        author: toPlainText(owner?.display_name, 60),
        askedAt: isoFromUnixSeconds(item.creation_date),
      };
    })
    .filter((item): item is InterviewQuestion => item !== null);

  writeCache(cacheKey, items, STACKEXCHANGE_TTL_MS);

  return {
    items,
    meta: {
      source: 'Stack Overflow',
      cached: false,
      fetchedAt: new Date().toISOString(),
      count: items.length,
    },
  };
};

/* -------------------------------------------------------------------------- */
/* Arbeitnow — live developer job listings                                    */
/* -------------------------------------------------------------------------- */

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  tags: string[];
  url: string;
  postedAt: string;
  excerpt: string;
}

const ARBEITNOW_TTL_MS = 30 * 60 * 1000;
const ROLE_PATTERN = /^[a-zA-Z0-9+#./&\- ]{1,40}$/;

export const isAllowedRoleQuery = (role: string): boolean =>
  role.trim().length === 0 || ROLE_PATTERN.test(role.trim());

/**
 * The board carries many German-language titles, so a literal "frontend" match
 * finds very few roles. These synonyms describe the same work a student is
 * preparing for; they never invent a listing, they only widen the filter.
 */
const ROLE_ALIASES: Record<string, readonly string[]> = {
  frontend: [
    'frontend',
    'react',
    'vue',
    'angular',
    'javascript',
    'typescript',
    'web developer',
    'webentwickler',
    'ui',
  ],
  backend: [
    'backend',
    'api',
    'node',
    'java',
    'python',
    'golang',
    'software engineer',
    'softwareentwickler',
  ],
  'full stack': ['full stack', 'fullstack', 'full-stack', 'software engineer'],
  data: ['data', 'analytics', 'sql', 'data science'],
  devops: ['devops', 'kubernetes', 'docker', 'cloud', 'sre', 'infrastructure'],
  'machine learning': ['machine learning', 'ml', 'ai', 'ki', 'deep learning', 'llm'],
};

/** Short terms must match a whole word, otherwise "ai" would hit "maintain". */
const matchesTerm = (haystack: string, term: string): boolean =>
  term.length <= 3
    ? new RegExp(`(^|[^a-z0-9])${term}([^a-z0-9]|$)`, 'i').test(haystack)
    : haystack.includes(term);

const mapJob = (raw: unknown): JobListing | null => {
  const job = asRecord(raw);
  if (!job) return null;

  const url = httpsUrl(job.url, ['arbeitnow.com']);
  const title = toPlainText(job.title, 120);
  if (!url || !title) return null;

  return {
    id: asString(job.slug) || url,
    title,
    company: toPlainText(job.company_name, 80),
    location: toPlainText(job.location, 80),
    remote: job.remote === true,
    tags: asStringList(job.tags, 5).map((tag) => toPlainText(tag, 24)),
    url,
    postedAt: isoFromUnixSeconds(job.created_at),
    excerpt: toPlainText(job.description, 220),
  };
};

const isJobList = (value: unknown): value is JobListing[] =>
  Array.isArray(value) &&
  value.every((item) => {
    const record = asRecord(item);
    return (
      record !== null &&
      typeof record.id === 'string' &&
      typeof record.title === 'string' &&
      typeof record.url === 'string' &&
      record.url.startsWith('https://') &&
      typeof record.remote === 'boolean'
    );
  });

/**
 * The Arbeitnow board is delivered as one JSON document, so it is fetched once,
 * filtered locally by the requested role and cached. This keeps the anonymous
 * 50 requests/day budget effectively untouched.
 */
export const getJobListings = async (
  role: string,
  limit: number
): Promise<ExternalResult<JobListing>> => {
  const roleQuery = role.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!isAllowedRoleQuery(roleQuery)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'That role filter is not valid.');
  }

  const roleKey = roleQuery.toLowerCase();
  const aliases = ROLE_ALIASES[roleKey];
  const tokens = roleKey.split(/[^a-z0-9]+/).filter((token) => token.length > 1);

  const cacheKey = buildCacheKey({
    provider: 'arbeitnow',
    resource: 'job-search',
    params: {
      role: roleKey,
      limit,
      match: aliases ? 'track-synonyms' : 'tokens',
      sort: 'newest',
    },
  });

  const cached = readCache(cacheKey, isJobList);
  if (cached) {
    return {
      items: cached,
      meta: { source: 'Arbeitnow', cached: true, fetchedAt: new Date().toISOString(), count: cached.length },
    };
  }

  const payload = asRecord(await requestJson(upstream.arbeitnow));
  if (!payload || !Array.isArray(payload.data)) {
    throw new ExternalApiError(
      502,
      'UPSTREAM_INVALID_RESPONSE',
      'The job board returned a response that could not be read.'
    );
  }

  const jobs = asArray(payload.data)
    .map(mapJob)
    .filter((job): job is JobListing => job !== null)
    .filter((job) => {
      const haystack =
        `${job.title} ${job.company} ${job.location} ${job.tags.join(' ')}`.toLowerCase();

      if (aliases) return aliases.some((term) => matchesTerm(haystack, term));
      if (tokens.length === 0) return true;
      return tokens.every((token) => matchesTerm(haystack, token));
    })
    .sort((a, b) => (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : 0))
    .slice(0, limit);

  writeCache(cacheKey, jobs, ARBEITNOW_TTL_MS);

  return {
    items: jobs,
    meta: { source: 'Arbeitnow', cached: false, fetchedAt: new Date().toISOString(), count: jobs.length },
  };
};

/* -------------------------------------------------------------------------- */
/* dev.to — developer reading                                                 */
/* -------------------------------------------------------------------------- */

export interface DeveloperArticle {
  id: number;
  title: string;
  description: string;
  url: string;
  coverImage: string;
  tags: string[];
  readingMinutes: number;
  reactions: number;
  author: string;
  publishedAt: string;
}

const DEVTO_TTL_MS = 30 * 60 * 1000;
const ARTICLE_TAG_PATTERN = /^[a-z0-9]{1,24}$/i;
/** Rolling top window requested from dev.to; part of the cache key. */
const DEVTO_TOP_DAYS = 7;

export const isAllowedArticleTag = (tag: string): boolean => ARTICLE_TAG_PATTERN.test(tag);

const isArticleList = (value: unknown): value is DeveloperArticle[] =>
  Array.isArray(value) &&
  value.every((item) => {
    const record = asRecord(item);
    return (
      record !== null &&
      typeof record.id === 'number' &&
      typeof record.title === 'string' &&
      typeof record.url === 'string' &&
      record.url.startsWith('https://')
    );
  });

export const getDeveloperArticles = async (
  tag: string,
  limit: number
): Promise<ExternalResult<DeveloperArticle>> => {
  const normalizedTag = tag.trim().toLowerCase();
  if (normalizedTag.length > 0 && !isAllowedArticleTag(normalizedTag)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'That reading topic is not a valid tag.');
  }

  // An empty tag (the global feed) and the literal tag "top" are different
  // queries, so the tag is always part of the key instead of a sentinel.
  const cacheKey = buildCacheKey({
    provider: 'devto',
    resource: 'article-search',
    params: { tag: normalizedTag, limit, top: DEVTO_TOP_DAYS },
  });

  const cached = readCache(cacheKey, isArticleList);
  if (cached) {
    return {
      items: cached,
      meta: { source: 'dev.to', cached: true, fetchedAt: new Date().toISOString(), count: cached.length },
    };
  }

  const params = new URLSearchParams({ per_page: String(limit), top: String(DEVTO_TOP_DAYS) });
  if (normalizedTag) params.set('tag', normalizedTag);

  const payload = await requestJson(`${upstream.devTo}/articles?${params.toString()}`, {
    Accept: 'application/vnd.forem.api-v1+json',
  });
  if (!Array.isArray(payload)) {
    throw new ExternalApiError(
      502,
      'UPSTREAM_INVALID_RESPONSE',
      'dev.to returned a response that could not be read.'
    );
  }

  const items = payload
    .map((raw): DeveloperArticle | null => {
      const article = asRecord(raw);
      if (!article) return null;

      const url = httpsUrl(article.url, ['dev.to']);
      const title = toPlainText(article.title, 160);
      if (!url || !title) return null;

      const user = asRecord(article.user);

      return {
        id: asNumber(article.id),
        title,
        description: toPlainText(article.description, 200),
        url,
        coverImage: httpsUrl(article.cover_image) || httpsUrl(article.social_image),
        tags: asStringList(article.tag_list, 3),
        readingMinutes: asNumber(article.reading_time_minutes),
        reactions: asNumber(article.public_reactions_count),
        author: toPlainText(user?.name, 60),
        publishedAt: isoFromDateString(article.published_at),
      };
    })
    .filter((article): article is DeveloperArticle => article !== null);

  writeCache(cacheKey, items, DEVTO_TTL_MS);

  return {
    items,
    meta: { source: 'dev.to', cached: false, fetchedAt: new Date().toISOString(), count: items.length },
  };
};
