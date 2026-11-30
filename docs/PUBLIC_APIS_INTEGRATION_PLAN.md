# Public APIs Integration Plan

Research source: [public-apis/public-apis](https://github.com/public-apis/public-apis) (MIT licensed), cloned to a temporary
directory outside this project (`~/public-apis-research/repo`, shallow clone of `master` on 2026-11-24). The repository
itself was **not** copied into CodeVerse; only the API entries relevant to this platform were extracted.

Every shortlisted endpoint below was called live with `curl` on 2026-11-24 from the development machine. An entry in the
public-apis README was never treated as proof that an API is free, alive or usable.

---

## 1. What the repository contains

`README.md` (≈387 KB) is a single table index of ~1,400 APIs across 50+ categories, each with four columns: `API`,
`Description`, `Auth`, `HTTPS`, `CORS`. The categories that needed inspection for a student learning and career platform:

| Category | Section | Relevance |
| --- | --- | --- |
| Development | line 746 | GitHub, package registries, Q&A, code execution |
| Open Source Projects | line 2193 | GitHub stats, badges, libraries metadata |
| Programming | line 2324 | Contest data, online judges, code execution |
| Jobs | line 1886 | Job boards, internship and remote listings |
| News | line 2055 | Developer/tech news feeds |
| Machine Learning | line 1941 | AI providers (CodeVerse already uses Gemini) |

The README records metadata only. It does not state rate limits, terms of service, data licensing or deprecation status,
so each candidate was checked against its own documentation and a live request.

---

## 2. Audit of the existing CodeVerse application

Stack: Next.js 14 (App Router, React 18, TypeScript) → Express 5 API (`/api/*`) → MongoDB (Mongoose) → Firebase
Authentication with server-side ID-token verification → Google Gemini for AI features.

| Surface | Route | Data today | Gap found |
| --- | --- | --- | --- |
| Dashboard | `/dashboard` | `/gamification/stats`, `/projects?sort=recommended` (real) | "Recent activity" has no data source; per-day tracking is not connected |
| Domains | `/dashboard/domains`, `/domains/[slug]` | `/domains`, `/domains/:slug/projects` (real, seeded) | none |
| Projects | `/dashboard/projects`, `/projects/[id]` | `/projects` (real) | no external reference material for the technologies a project requires |
| Project workspace | `/projects/[id]/workspace` | `/mentor/ask`, `/mentor/verify`, `/evaluator/review` (real AI) | none |
| AI Mentor | `/dashboard/mentor` | `/mentor/ask` with 7 modes incl. `interview` (real AI) | no real interview question bank to practise against |
| Learning roadmap | `/dashboard/roadmap` (nav link) | — | **page does not exist**; link 404s |
| Skills | `/dashboard/skills` (nav link) | — | **page does not exist**; link 404s |
| Interview preparation | `/dashboard/interview` (nav link) | — | **page does not exist**; link 404s; only the mentor's `interview` mode exists |
| Career readiness | `/dashboard/readiness` (nav link) | — | **page does not exist**; link 404s; no job data anywhere in the product |
| Portfolio | `/portfolio/[username]` | `/portfolio/:username` (real) | links out to GitHub but shows no public repo evidence |
| Community | `/dashboard/community` | `/community/posts` CRUD (real) | no developer reading/news; discussions only |
| Profile / settings | `/dashboard/settings` | device-local preferences | no account settings API (documented as intentional) |
| Admin | `/dashboard/admin` | `/admin/overview`, `/projects` (real, role-gated) | none |

Conclusion: the platform is not hollow — most features read real MongoDB or Gemini data. The genuine gaps that an external
API can fill without duplicating a feature are (a) interview practice content, (b) career/job market data, (c) reference
implementations for a project's stack, and (d) developer reading in the community. Two of those gaps are already
advertised in the sidebar (`Mock interview`, `Job readiness`) and currently 404.

---

## 3. Verification method

For every shortlisted API the following was recorded from a live call and the vendor's own documentation:

- does the endpoint answer without a paid account,
- HTTP status and rough latency from this machine,
- whether a key is mandatory or optional,
- rate limits (documented, or read from response headers when documented limits are absent),
- CORS (only relevant if the browser called it directly — CodeVerse proxies through its own server),
- terms of service and data licensing constraints,
- maintenance signals (recent activity, deprecation notices).

---

## 4. Selection table

| API | Category | CodeVerse feature | Free tier | API key | Integration priority | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| [GitHub REST API](https://docs.github.com/en/rest) | Development / Open source | Project detail → *Reference implementations* | 60 req/h unauthenticated per IP; 5,000/h with a token | Optional (raises limits only) | High | **Recommended** |
| [Stack Exchange API](https://api.stackexchange.com/docs) | Development / Q&A | Interview preparation → practice questions | 300 quota/day per IP without a key; 10,000/day with one | Optional | High | **Recommended** |
| [Arbeitnow Job Board API](https://documenter.getpostman.com/view/18545278/UVJbJdKh) | Jobs | Career readiness → live roles | 50 requests/day per IP, no key | None | High | **Recommended** |
| [DEV (Forem) API](https://developers.forem.com/api/v1) | News / Community | Community → *Developer reading* | Public article reads free; write limits unused | None for public reads | Medium | **Recommended** |
| [Codeforces API](https://codeforces.com/apiHelp) | Programming | Contest calendar for practice | Public, keyless | None | Medium | Optional — verified `200`, deferred |
| [RemoteOK API](https://remoteok.com/api) | Jobs | Career readiness | Keyless | None | Low | **Rejected** |
| [KONTESTS](https://kontests.net/api) | Programming | Contest calendar | — | None | — | **Rejected** |
| [NewsAPI](https://newsapi.org/) | News | Developer news | Developer plan: 100 req/day, localhost only | Required | Low | **Rejected** |
| [GNews](https://gnews.io/) | News | Developer news | 100 req/day | Required | Low | **Rejected** |
| [daily.dev](https://docs.daily.dev/public-api/) | News | Developer news | Key required, CORS disabled | Required | Low | **Rejected** |
| [Adzuna](https://developer.adzuna.com/overview) | Jobs | Career readiness | Trial | Required (id + key) | Low | **Rejected** |
| [Jooble](https://jooble.org/api/about) | Jobs | Career readiness | Partner key | Required | Low | **Rejected** |
| [Findwork](https://findwork.dev/developers/) | Jobs | Career readiness | Limited free tier | Required | Low | **Rejected** |
| [The Muse](https://www.themuse.com/developers/api/v2) | Jobs | Career readiness | Key required | Required | Low | **Rejected** |
| [Libraries.io](https://libraries.io/api) | Open source | Dependency metadata | Key required | Required | Low | **Rejected** |
| [Judge0 CE](https://ce.judge0.com/) | Programming | Run student code | Key / self-host | Required | Low | **Rejected** |
| [HackerEarth](https://www.hackerearth.com/docs/wiki/developers/v4/) | Programming | Run student code | Key required | Required | Low | **Rejected** |
| [Open Skills](https://github.com/workforce-data-initiative/skills-api/wiki/API-Overview) | Jobs | Skill taxonomy | HTTP only, no HTTPS | None | Low | **Rejected** |
| MDN / roadmap.sh | Learning resources | Documentation links | No public API listed in the repository | — | — | **Rejected** |
| Hacker News | News | Developer news | Not present in the repository | — | — | **Rejected** |

**APIs researched: 20. Recommended: 4. Optional: 1. Rejected: 15.**

### Why each recommended API was selected

**GitHub REST API — project detail "Reference implementations".**
Live check: `GET /search/repositories` returned `200` in 0.78 s; `/rate_limit` reported `X-RateLimit-Limit: 60` for an
anonymous caller. Public repository metadata is exactly what a learner needs when starting a project: how a production
React/Next.js/Express codebase is actually laid out. Integration is read-only and keyless; `GITHUB_TOKEN` is optional and
only raises the quota. No OAuth, no scopes, no private repositories, therefore no GitHub data beyond what any anonymous
visitor can see. Only `full_name`, `html_url`, `description`, stars, language, licence and last push are stored in the
response — never repository contents.

**Stack Exchange API — interview preparation.**
Live check: `GET /2.3/search/advanced?tagged=javascript&site=stackoverflow` returned `200` with real, highly-voted
questions. Keyless quota is 300 units/day per IP, which is generous for a cached, server-proxied read of one tag at a
time; `STACKEXCHANGE_KEY` is optional and raises it to 10,000. Content is CC BY-SA 4.0, so the UI attributes the author
and links to the original thread on every item, and never re-publishes question bodies. This gives the existing
`Mock interview` nav entry real material instead of leaving it a 404.

**Arbeitnow Job Board API — career readiness.**
Live check: `200`, `2.28 MB`, `X-RateLimit-Limit: 50`, `Access-Control-Allow-Origin: *`. Keyless and documented as a free
public job feed; the payload is a single JSON array of remote/EU roles with title, company, tags, location and canonical
URL. Because the whole board arrives in one request, CodeVerse caches it for 30 minutes server-side and filters by role
keywords locally, which keeps the daily request budget at a handful. Listings always link to the original posting; the UI
states the source and that CodeVerse does not endorse the roles. This replaces a nav entry (`Job readiness`) that
currently 404s.

**DEV (Forem) API — community "Developer reading".**
Live check: `GET https://dev.to/api/articles?per_page=2&top=7` returned `200`. Public article reads need no key
(per Forem's API docs, write endpoints and `/users/me` do). Read limits are not documented; CodeVerse makes at most two
requests per 30 minutes per tag thanks to a shared server-side cache, which is far below any observed threshold. Only
title, description, canonical URL, tags, reading time, reaction count and author name are surfaced, always linked to the
original article with the author credited.

### Why the others were rejected

- **KONTESTS** — the endpoint from the repository (`https://kontests.net/api/v1/all`) returns **404**. A dead API cannot
  be integrated. Codeforces covers the same need and is verified live, but was deferred to keep this change focused.
- **RemoteOK** — its own response body requires a *dofollow* link back and a source mention for every use; it also ships
  a ~1.7 MB array for 100 records. Arbeitnow satisfies the same user need with no attribution mandate.
- **NewsAPI / GNews / daily.dev** — all require a key, and NewsAPI's free tier is restricted to localhost development, so
  it cannot legally back a deployed student product. dev.to already provides developer-specific reading without a key.
- **Adzuna / Jooble / Findwork / The Muse** — keyed partner APIs with per-market terms and short or no caching rights;
  each would add a credential the project does not have and a contract it cannot satisfy.
- **Libraries.io** — key required (and rate-limited to 60 req/min on free tier) for metadata that the GitHub integration
  already conveys at project level.
- **Judge0 CE / HackerEarth** — remote code execution is a security and cost surface CodeVerse does not need; the
  workspace already evaluates submissions through the existing Gemini evaluator.
- **Open Skills** — HTTP only (no TLS) and effectively unmaintained.
- **MDN, roadmap.sh, Hacker News** — learning/news sources people expect, but none publishes a public API listed in this
  repository, so they cannot be added through this exercise without inventing an integration.

---

## 5. Integration architecture

All external calls terminate in the Express API; the browser never sees a third-party key, and no external host is called
from client code.

```
Next.js page ──apiFetch──▶ /api/integrations/*  (authenticate → per-user rate limit → TTL cache)
                                   │
                                   ├─ api.github.com/search/repositories   (optional GITHUB_TOKEN)
                                   ├─ api.stackexchange.com/2.3/search     (optional STACKEXCHANGE_KEY)
                                   ├─ arbeitnow.com/api/job-board-api
                                   └─ dev.to/api/articles
```

Rules applied to every integration:

1. **Authentication first.** All endpoints sit behind the existing `authenticate` middleware (application JWT or verified
   Firebase ID token). Anonymous callers get `401`.
2. **Per-user throttling.** A shared `INTEGRATIONS_RATE_LIMIT_PER_HOUR` limiter (default 60) buckets by user id, so a
   student cannot use CodeVerse as a free proxy for GitHub or Stack Exchange.
3. **Bounded upstream calls.** Hard limits on page size, a whitelist/validation pass on every query parameter, an
   `AbortController` timeout (`EXTERNAL_API_TIMEOUT_MS`, default 8 s) and a 2 MB response cap.
4. **Shared TTL cache.** GitHub 15 min, Stack Exchange 60 min, Arbeitnow 30 min, dev.to 30 min. Two students browsing the
   same topic cost one upstream request. `meta.cached` tells the UI (and the report) whether the data was reused.
5. **Response validation, not trust.** Each payload is narrowed field by field; unknown fields are dropped; every link
   must parse as `https:` and belong to the provider's own host, which prevents an upstream compromise from injecting an
   arbitrary destination.
6. **Honest failure.** Upstream timeout → `504 UPSTREAM_TIMEOUT`; exhausted quota / 429 → `429 UPSTREAM_RATE_LIMITED`;
   malformed body → `502 UPSTREAM_INVALID_RESPONSE`; unreachable → `503 UPSTREAM_UNAVAILABLE`. No canned fallback data is
   ever returned, and the UI shows the error with a retry.
7. **No personal data leaves the server.** Requests carry only a technology name, a Stack Overflow tag, a role keyword or
   a tag list. No email, name, uid, XP or project content is sent to any of the four providers.

### Configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | No | Raises GitHub quota from 60 to 5,000 req/h (public data only, no scopes needed) |
| `STACKEXCHANGE_KEY` | No | Raises Stack Exchange quota from 300 to 10,000/day |
| `EXTERNAL_API_TIMEOUT_MS` | No | Upstream timeout, default `8000` |
| `INTEGRATIONS_RATE_LIMIT_PER_HOUR` | No | Per-user ceiling, default `60` |

None of the four integrations becomes unavailable without a key: all four work anonymously. If an optional token is
present but rejected by the provider, the endpoint reports `UPSTREAM_AUTH_FAILED` instead of silently degrading.

---

## 6. Feature mapping (what gets built)

| CodeVerse page | API | What the student sees | Why it earns its place |
| --- | --- | --- | --- |
| `/dashboard/interview` (new page behind an existing 404 nav link) | Stack Exchange | Highest-voted real questions for the chosen technology, with score, answer count, accepted marker, tags, author and source link | Turns "Mock interview" from a dead link into preparation material; the AI mentor already provides the rehearsal |
| `/dashboard/readiness` (new page behind an existing 404 nav link) | Arbeitnow | Live developer roles filtered by track, with company, location, remote flag, tags, posting date and outbound apply link | The platform promises career readiness but had no labour-market data at all |
| `/projects/[projectId]` | GitHub | Three to six well-starred public reference repositories for the project's primary technology, with licence and stars | Students starting a build get real code to read, next to the spec they already have |
| `/dashboard/community` | dev.to | Four recent developer articles under the existing discussions | Community becomes a place to read as well as post, without adding a duplicate dashboard section |

No new dashboard section repeats an existing one, and no page is restyled. Existing components (`PageHeader`, `Card`,
`Badge`, `Button`, `EmptyState`), the `forest`/`ivory` palette and the `apiFetch` client are reused throughout. Each new
section carries loading, empty and error states, and states its data source with a link back.
