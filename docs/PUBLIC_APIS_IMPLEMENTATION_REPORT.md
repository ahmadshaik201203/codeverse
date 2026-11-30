# Public APIs Implementation Report

Companion to `docs/PUBLIC_APIS_INTEGRATION_PLAN.md`. Everything below was executed on this machine on 2026-11-24.

---

## 1. Numbers

| Metric | Count |
| --- | --- |
| APIs researched from `public-apis` | 20 |
| APIs integrated | 4 (GitHub, Stack Exchange, Arbeitnow, dev.to) |
| APIs classified optional | 1 (Codeforces — verified live, deferred) |
| APIs rejected | 15 |
| Backend files added | 3 |
| Backend files modified | 3 |
| Frontend files added | 3 |
| Frontend files modified | 2 |
| New automated tests | 12 backend + 5 frontend |
| Total suite after the change | 62 backend, 43 frontend |

---

## 2. What was integrated and why

### 2.1 GitHub REST API → `/projects/[projectId]`

**Benefit.** A student opening a project spec now sees three well-starred public repositories that use the
project's primary technology, with description, stars, language and licence. Reading a real codebase is the
missing step between "here is a spec" and "build it".

**Scope discipline.** Read-only search of public repositories. No OAuth, no scopes, no private data, no
repository contents stored. `GITHUB_TOKEN` is optional and only lifts the anonymous 60 req/h limit to 5,000.

**Live evidence.** `GET /api/integrations/github/repos?technology=Next.js&limit=3` → `200`, 924 ms (cold),
first item `vercel/next.js`, 143,628 stars, `MIT`, `pushed_at 2026-11-24T11:48:03Z`. Repeat call → `200`, 4 ms,
`meta.cached=true`. `Express` → `200` in 579 ms. `C++` (quoted-phrase search fails for that name) → `200` in
603 ms via the simplification fallback.

### 2.2 Stack Exchange API → `/dashboard/interview`

**Benefit.** The sidebar already linked to "Mock interview", which 404'd. The page now shows the
highest-voted real Stack Overflow threads for the chosen technology, with score, answer count, accepted
marker, tags, author and a link to the original thread — material to prepare with, next to the existing AI
mentor that runs the rehearsal.

**Licensing.** CC BY-SA 4.0 content: every card links to the source thread, credits the author, and the page
states the licence. Question bodies are never reproduced, only titles and metadata.

**Live evidence.** `topic=reactjs` → `200`, 500 ms, 4 items. `topic=system-design` → `200`, 330 ms, 4 items.
Sample: "How can I remove a specific item from an array in JavaScript?", score 12,260, 51 answers, accepted,
asked by Walker.

### 2.3 Arbeitnow Job Board API → `/dashboard/readiness`

**Benefit.** "Job readiness" was another 404 in a product that promises career readiness. The page now lists
live roles for the track a student is preparing for, with company, location, remote flag, tags, posting date
and a link to the original posting.

**Rate-limit strategy.** The board is one ~2.3 MB document covering 300 listings with a 50 requests/day
budget, so the server fetches it once, filters locally and caches for 30 minutes. A full page of results
costs at most one upstream request per half hour, shared by all students.

**Live evidence (final build).** frontend → 3, backend → 9 (capped), full stack → 9 (capped), data → 5,
devops → 3, machine learning → 9 (capped); 155–669 ms per request. Sample titles include "Java Backend
Developer (m/w/d) – AdTech, Spring Boot & AI" and "DevOps Engineer (m/w/d) – Infrastructure & Developer
Enablement".

### 2.4 DEV (Forem) API → `/dashboard/community`

**Benefit.** The community page was post-only. It now carries "Developer reading": four recent dev.to
articles with author, reading time, reaction count and a link to the original. Discussions remain the primary
surface and are unaffected if dev.to is unavailable.

**Live evidence.** `tag=webdev` → `200`, 467 ms, 4 items; `tag=ai` → `200`, 419 ms, 4 items. Sample:
"I turned my GitHub contribution graph into a Bloomberg-style trading terminal" by Hanzla Baig, 5 min read.

---

## 3. Exact CodeVerse pages integrated

| Page | Route | Integration | Section |
| --- | --- | --- | --- |
| Interview preparation (new page, previously a 404 sidebar link) | `/dashboard/interview` | Stack Exchange | Topic chips + question list + mock-interview CTA |
| Career readiness (new page, previously a 404 sidebar link) | `/dashboard/readiness` | Arbeitnow | Track chips + live role cards |
| Project detail | `/projects/[projectId]` | GitHub | "Reference implementations" below the project columns |
| Community | `/dashboard/community` | dev.to | "Developer reading" below the discussions |

No page was redesigned, no dashboard section duplicates another, and no navigation entry was added beyond the
two links that already existed and previously 404'd.

---

## 4. Files

**Backend — added**

- `server/src/services/externalApis.ts` — shared upstream client: TTL cache, `AbortController` timeout,
  response-size guard, status mapping, per-provider field narrowing, URL host allow-lists, HTML stripping.
- `server/src/controllers/integration.controller.ts` — query validation and the `{ data, meta }` envelope.
- `server/src/routes/integration.routes.ts` — authentication + per-user hourly limiter for all four routes.
- `server/src/__tests__/integrations.test.ts` — 12 tests against a local stub upstream.

**Backend — modified**

- `server/src/config/env.ts` — `GITHUB_TOKEN`, `STACKEXCHANGE_KEY`, `EXTERNAL_API_TIMEOUT_MS`,
  `INTEGRATIONS_RATE_LIMIT_PER_HOUR`.
- `server/src/app.ts` — mounts `/api/integrations`.
- `server/.env.example` — documents the four variables (names only).

**Frontend — added**

- `client/lib/integrations.ts` — typed wrappers over the existing `apiFetch` client.
- `client/app/dashboard/interview/page.tsx` — interview preparation.
- `client/app/dashboard/readiness/page.tsx` — career readiness.
- `client/__tests__/integrations.test.tsx` — 5 state tests (mocked API client).

**Frontend — modified**

- `client/app/dashboard/community/page.tsx` — "Developer reading" section with independent loading/error state.
- `client/app/projects/[projectId]/page.tsx` — "Reference implementations" section.

**Docs**

- `docs/PUBLIC_APIS_INTEGRATION_PLAN.md` — Phase 4 selection report.
- `docs/PUBLIC_APIS_IMPLEMENTATION_REPORT.md` — this report.

**Root `.env.example`** — added the optional integration variables to the template.

---

## 5. Environment variables and API keys

| Variable | Required | Default | Effect |
| --- | --- | --- | --- |
| `GITHUB_TOKEN` | No | unset | 60 → 5,000 req/h for public repository search |
| `STACKEXCHANGE_KEY` | No | unset | 300 → 10,000 quota/day |
| `EXTERNAL_API_TIMEOUT_MS` | No | `8000` | Upstream timeout |
| `INTEGRATIONS_RATE_LIMIT_PER_HOUR` | No | `60` | Per-user ceiling across all four endpoints |

**No credential is required for any integrated API.** With every optional variable unset, all four endpoints
work anonymously and were verified that way. `server/.env` was not read, modified or created by this work, and
no key value appears in any project file, log or response.

Missing-key behaviour: because the APIs are keyless, there is no "not configured" card to show. If an optional
token is present but invalid, the provider's 401/403 is mapped to `UPSTREAM_AUTH_FAILED` (502) with a message
that names the cause, and the page shows the error with a retry — never stale or invented data.

---

## 6. Security measures

1. **Server-side only.** The browser calls `/api/integrations/*` on the CodeVerse API; no third-party host is
   called from client code and no upstream credential can reach the bundle.
2. **Authentication required.** `authenticate` runs before every integration route; anonymous requests get
   `401` before any upstream call (verified live: anonymous `/integrations/articles` → `401`).
3. **Per-user throttling.** `INTEGRATIONS_RATE_LIMIT_PER_HOUR` (60) buckets by authenticated user id with IP
   fallback, so CodeVerse cannot be used as a proxy to burn the server's provider quota.
4. **Bounded upstream work.** Whitelisted/validated parameters, hard page-size caps (6 GitHub, 10 questions,
   12 jobs, 6 articles), an `AbortController` timeout and an 8 MB body guard.
5. **Response validation.** Every payload is narrowed field by field; unknown fields are dropped; all links
   must be `https:` on the provider's own host (`github.com`, `stackoverflow.com`/`stackexchange.com`,
   `arbeitnow.com`, `dev.to`), which prevents an upstream compromise from injecting a destination.
6. **No HTML passthrough.** Provider HTML is stripped and entities decoded server-side, so nothing is
   `dangerouslySetInnerHTML`'d; the UI renders plain text and badges.
7. **No personal data leaves the server.** Queries carry a technology name, a Stack Overflow tag, a role
   keyword or a tag list — never an email, name, uid, XP or project content.
8. **Honest error surface.** 504 timeout, 429 upstream quota, 502 invalid body, 503 unreachable; upstream
   error text is never forwarded (asserted in tests).
9. **Unchanged auth and data.** No Firebase code, provisioning code, Mongo model, role or existing user record
   was touched. The Gemini integration and every pre-existing endpoint are untouched.

---

## 7. Test results

Run on this machine after the final change:

| Check | Command | Result |
| --- | --- | --- |
| Backend TypeScript | `npx tsc --noEmit` (server) | 0 errors |
| Backend tests | `npm test` (server) | **62 passed, 0 failed** (was 49) |
| Backend build | `npm run build` (server) | exit 0 |
| Frontend TypeScript | `npx tsc --noEmit` (client) | 0 errors |
| Frontend tests | `npm test` (client) | **43 passed, 0 failed** across 7 files (was 37) |
| Frontend lint | `npm run lint` (client) | no warnings or errors |
| Frontend build | `npm run build` (client) | exit 0; `/dashboard/interview` and `/dashboard/readiness` emitted |

### Backend test coverage (`server/src/__tests__/integrations.test.ts`)

These tests do **not** call the real providers. A local `http` server stands in for them, so the real fetch
path, socket, timeout, status mapping, JSON validation and cache are exercised — only the remote host is
replaced. MongoDB runs in the isolated `codeverse_integrations_test` database.

1. all four endpoints reject anonymous callers with `401` and make zero upstream calls
2. GitHub results are mapped and narrowed; `http://` and foreign-host links are dropped; second read is served
   from cache without a second upstream request
3. Stack Overflow questions are mapped, entities decoded, foreign links dropped; an invalid tag is rejected
   with `422` **before** any upstream request
4. jobs are filtered by role, HTML stripped, foreign-host listings dropped, newest first
5. a large (~2.3 MB) but valid job payload is accepted (regression test for the bug found in live testing)
6. dev.to articles are mapped; foreign and insecure links dropped
7. upstream `429` → `429 UPSTREAM_RATE_LIMITED` with a `retryAfterSeconds` hint and no data
8. upstream `403` with `x-ratelimit-remaining: 0` → `429`
9. upstream `500` → `502 UPSTREAM_ERROR` and upstream text is not leaked; unreadable body → `502`
   `UPSTREAM_INVALID_RESPONSE` with the raw body not leaked
10. slow upstream + reduced timeout → `504 UPSTREAM_TIMEOUT`, nothing cached
11. empty upstream result → `200` with `data: []` (no invented data)
12. missing/short `technology` → `422` without an upstream call; 61st request in an hour → `429 RATE_LIMITED`

### Frontend test coverage (`client/__tests__/integrations.test.tsx`)

The API client is mocked here — these assert UI behaviour only, and are labelled as mocked.

- interview page: requested topic and limit, rendered title/link (`target="_blank"`), CC BY-SA attribution
- switching topic refetches with the new tag
- error state shows the server message and recovers on retry
- empty state shows an honest message and no question rows
- readiness page: listing, company, remote flag, outbound link, disclaimer; unavailable state on `503`

---

## 8. Actual external verification (real network, real providers)

Method: the compiled API was started on `:5055`–`:5058` against throwaway databases
(`codeverse_*_check`, dropped afterwards), a temporary test account was registered there, and the real
endpoints were called. No existing database, user record or `.env` value was touched, and no credential was
used for any provider.

| Call | Status | Latency | Result |
| --- | --- | --- | --- |
| anonymous `/integrations/articles` | `401` | — | rejected before upstream |
| GitHub `Next.js` | `200` | 924 ms | 3 repos, `vercel/next.js`, 143,628 ★, MIT |
| GitHub `Express` | `200` | 579 ms | 3 repos |
| GitHub `C++` (fallback path) | `200` | 603 ms | 3 repos |
| GitHub `Next.js` (repeat) | `200` | 4 ms | `cached=true` |
| Stack Exchange `reactjs` | `200` | 500 ms | 4 questions |
| Stack Exchange `system-design` | `200` | 330 ms | 4 questions |
| dev.to `webdev` | `200` | 467 ms | 4 articles |
| dev.to `ai` | `200` | 419 ms | 4 articles |
| Arbeitnow `frontend` | `200` | 669 ms | 3 real roles |
| Arbeitnow `backend` | `200` | 214 ms | 9 real roles |
| Arbeitnow `full stack` | `200` | 186 ms | 9 real roles |
| Arbeitnow `data` | `200` | 155 ms | 5 real roles |
| Arbeitnow `devops` | `200` | 170 ms | 3 real roles |
| Arbeitnow `machine learning` | `200` | 185 ms | 9 real roles |

**Two real defects were found by this live pass and fixed, not papered over:**

1. The Arbeitnow board (~2.3 MB) exceeded the initial 2 MB response guard, so live jobs returned
   `502 UPSTREAM_INVALID_RESPONSE`. The guard was raised to 8 MB (still a real ceiling) and a regression test
   with a 5,000-listing payload was added. Re-verified live afterwards: `200`, 826 ms, real listing returned.
2. Role matching was literal, so "frontend" matched only 3 of 300 listings on a mostly German, general-purpose
   board. Track synonyms (measured against the live board: `react`, `typescript`, `software engineer`, `cloud`,
   `llm`, …) were added, with whole-word matching for 1–3 character terms so `ai` cannot match "maintain".
   Coverage after tuning is the table above.

---

## 9. What is verified, and what is not

**Verified.**

- All four integrations return real provider data through the CodeVerse API on a real socket.
- Authentication, per-user rate limiting, caching, timeouts, upstream `429`/`403`/`500`, unreadable bodies,
  HTTP-only/foreign links, empty results and invalid input behave as described above.
- Both new pages and both modified pages compile, lint cleanly and are included in the production build.
- Every pre-existing backend and frontend test still passes (62 + 43).

**Not verified, stated plainly.**

- The two new pages were **not** opened in a browser, and the modified project/community sections were not
  visually inspected. Layout was built from the existing components and design tokens; it has not been seen
  rendered. No screenshot was taken.
- The integration endpoints were exercised with the application's own JWT (registration flow). A Firebase ID
  token was not minted for these calls — the middleware is the same `authenticate` used by every other route
  and was not modified.
- `GITHUB_TOKEN` and `STACKEXCHANGE_KEY` were not configured, so the authenticated-quota path is untested
  (the anonymous path is what all results above used).
- Admin/student authorisation was not re-tested here: these endpoints require only a signed-in learner, and
  `requireRole` was not touched.
- Arbeitnow's board rotates; the per-track counts in §8 are a snapshot, not a guarantee.

---

## 10. Remaining work / suggested follow-ups

1. **Browser pass** of `/dashboard/interview`, `/dashboard/readiness`, a project page and the community page
   with a real signed-in learner, to confirm rendering and spacing at mobile and desktop widths.
2. **Configure the optional tokens** in a real deployment (`GITHUB_TOKEN`, `STACKEXCHANGE_KEY`) and re-check
   the authenticated-quota path.
3. **Codeforces contest calendar** — verified live (`/api/contest.list` → `200`, keyless) and deliberately
   deferred; it would give the interview page a "practice this week" contest list.
4. **Persist a GitHub username** on the portfolio so learners can show their own public repositories. This was
   intentionally not done because it would change the user record/model, which this task forbade.
5. **Distributed cache** — the TTL cache is in-process, matching the existing in-memory rate limiter. With more
   than one API instance, both would need a shared store (Redis) to keep provider quotas predictable.
6. **Revive the dead sidebar links** that remain (`/dashboard/my-projects`, `/dashboard/roadmap`,
   `/dashboard/skills`, `/dashboard/resume`). Only the two links that this task's feature list covered
   (interview preparation, career readiness) were created.
