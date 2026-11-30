# Phase 7.3.2 — Live Public Access & Authorization Verification Report

**Date:** 2026-11-28 (retry run)
**Scope:** Verification only. No source changes, no database writes, no `.env` changes, no token minting, no temporary token files, no Atlas security changes.
**Outcome:** Atlas became reachable. Preconditions met; public read access, protected routes, real Firebase sign-in and regression checks were completed. Two items remain **NOT VERIFIED** (per-slug signed-in rendering for all 16 domains, and two-account data isolation) and one **unresolved anomaly** is documented in §6.

---

## 1. Atlas health and database confirmation — PASS

`GET /api/health` (started with `npm start`, `node dist/index.js`):

```
HTTP 200
{"status":"ok","database":"connected","databaseName":"codeverse","timestamp":"2026-11-28T14:25:54.449Z"}
```

Startup log:

```
[Database] MongoDB connection established (database "codeverse").
[CodeVerse Server] Listening on port 5000
```

Connection target (sanitized — credentials never printed, read back or modified):

- `mongodb+srv://` → `cluster0.hfvnsrx.mongodb.net`, path `/codeverse`
- `ALLOW_LOCAL_FALLBACK`: not set (defaults to `false`)

Because the local fallback is off, a successful start proves the process attached to the **Atlas cluster**, not a local `mongod`. No `.env` change was needed; the previous IP-whitelist failure is resolved.

---

## 2. Public domain endpoints without authentication — PASS

`GET /api/domains/:slug`, requested with no `Authorization` header. Every response has exactly one top-level key (`domain`) and exactly the nine approved fields — `name`, `slug`, `description`, `category`, `icon`, `skills`, `technologies`, `difficulty`, `careerRoles`.

| # | Slug | Status | Fields | Extra fields | Missing fields |
|---|---|---|---|---|---|
| 1 | artificial-intelligence | 200 | 9 | none | none |
| 2 | machine-learning | 200 | 9 | none | none |
| 3 | deep-learning | 200 | 9 | none | none |
| 4 | generative-ai | 200 | 9 | none | none |
| 5 | llms | 200 | 9 | none | none |
| 6 | nlp | 200 | 9 | none | none |
| 7 | computer-vision | 200 | 9 | none | none |
| 8 | data-science | 200 | 9 | none | none |
| 9 | data-analytics | 200 | 9 | none | none |
| 10 | data-engineering | 200 | 9 | none | none |
| 11 | business-intelligence | 200 | 9 | none | none |
| 12 | full-stack-development | 200 | 9 | none | none |
| 13 | mobile-app-development | 200 | 9 | none | none |
| 14 | desktop-development | 200 | 9 | none | none |
| 15 | cloud-computing | 200 | 9 | none | none |
| 16 | cybersecurity | 200 | 9 | none | none |

**16/16 pass.** No `_id`, `__v`, timestamps, user/owner references, tokens or internal fields appear in any payload. Actual response body for `cybersecurity`:

```json
{
  "domain": {
    "slug": "cybersecurity",
    "careerRoles": ["Security Analyst", "SOC Analyst", "Penetration Tester"],
    "category": "Infrastructure",
    "description": "Network defense, secure systems & threat detection",
    "difficulty": "Beginner",
    "icon": "ShieldCheck",
    "name": "Cybersecurity",
    "skills": ["Network Security", "Threat Detection", "Cryptography Fundamentals", "Secure Configuration"],
    "technologies": ["Wireshark", "Nmap", "Burp Suite", "Linux", "Python"]
  }
}
```

### Unknown slug — PASS (real 404)

```
GET /api/domains/definitely-not-a-domain-xyz
HTTP 404  {"message":"Domain not found"}
```

In the browser (clean profile) the same URL renders the **"Domain not found"** state with *"This domain may have been renamed or is not published yet."* and a *Back to domains* action — no login redirect, no substituted content.

---

## 3. Protected endpoints without authentication — PASS (all 401)

Each request was sent with no `Authorization` header. Every response was `401` with
`{"error":{"code":"UNAUTHORIZED","message":"Authorization denied. No token provided."},"requestId":"…"}`.

| Endpoint | Status |
|---|---|
| `GET /api/domains` (catalogue list) | 401 |
| `GET /api/domains/cybersecurity/projects` | 401 |
| `POST /api/ai/project-blueprint` | 401 |
| `GET /api/ai/project-blueprint/:projectId` | 401 |
| `GET /api/progress/me` | 401 |
| `POST /api/progress/start` | 401 |
| `POST /api/mentor/ask` | 401 |
| `POST /api/evaluator/review` | 401 |
| `GET /api/resources/bookmarks` | 401 |
| `POST /api/resources/:slug/bookmark` | 401 |
| `GET /api/projects` | 401 |
| `GET /api/auth/me` | 401 |
| `GET /api/gamification/stats` | 401 |
| `GET /api/analytics/summary` | 401 |
| `GET /api/admin/overview` | 401 |
| `GET /api/integrations/jobs` | 401 |

**16/16 protected probes returned 401.** Blueprint generation, enrolment/progress, bookmarks, AI mentor, evaluation, admin and analytics all remain closed to anonymous callers, and the public detail route does not expose them.

---

## 4. Public domain pages in the browser (signed out) — PASS

All 16 `/domains/{slug}` pages were requested from the dev server with no session:

- **16/16 returned HTTP 200**, empty `redirect_url`, public shell (Navbar + Footer) plus the loading skeleton, and **no login form** in the served HTML.
- Client rendering was checked directly in a clean browser profile: `/domains/data-science` rendered `h1 "Data Science"` with the *Required skills / Technologies / Target roles / Ready to build?* sections; `/domains/cybersecurity` (earlier clean-profile load) rendered `h1 "Cybersecurity"`.
- The signed-out call-to-action is present and correct: *"Sign in to generate blueprints, bookmark projects and track your progress."* with **Sign in** and **Get started** buttons; project links point at `/login` for anonymous visitors.

Content correctness for the remaining 14 slugs is covered by the 16/16 API payload checks and the 16/16 server-render checks above; per-slug client rendering was spot-checked on two.

---

## 5. Signed-in verification with the real Firebase login flow — PASS (with one scope limit)

Sign-in was completed by the account owner through the sign-in form in the shared browser; no account was created or modified and no token was minted. Evidence of the real flow: `POST https://identitytoolkit.googleapis.com/v1/accounts:lookup` → 200, then `POST http://localhost:5000/api/auth/session` → 200, landing on `/dashboard` with the account greeting.

| Check | Result |
|---|---|
| Dashboard after sign-in | `h1 "Welcome back, ahmadshaik201203"` |
| Domain detail while signed in (`/domains/cybersecurity`) | `h1 "Cybersecurity"` inside **dashboard chrome**; the public *Sign in* CTA is **absent**; the project action links to `/domains/cybersecurity/projects` |
| Project listing (`/domains/cybersecurity/projects`) | `GET /api/domains/cybersecurity/projects` → **200**; renders "Cybersecurity capstone projects", "1 AVAILABLE", the project card |
| Dashboard navigation intact (`/dashboard/projects`) | Renders "Choose what to build next" with the full sidebar (15 `/dashboard/*` links) |
| `GET /api/auth/me` with the live session | 200, **no password/hash field** in the payload |
| `GET /api/progress/me` | 200 (this account has no enrolled projects: 0 records) |
| Same endpoint with `?userId=000000000000000000000000` | 200, identical result set — a client-supplied user id is ignored |
| Same endpoint with no token | 401 |

**Limit (NOT VERIFIED):** per-slug signed-in rendering was exercised on `/domains/cybersecurity` only; the remaining 15 slugs share the same page component and the same public payloads, but were not individually loaded while signed in (the clean-profile tab was left unresponsive by an automated iframe sweep). Dashboard chrome itself is verified working.

---

## 6. User-owned data scoping

**Verified:**
- Unauthenticated `GET /api/progress/me` → 401; authenticated with the real session → 200.
- Identity is taken from the verified token: a `userId` query parameter is ignored (identical result with and without a foreign id).
- Route definitions accept no user id from the request (`progress.routes.ts` scopes every handler to `req.user`), and `/api/auth/me` returns the session user without a password hash.

**NOT VERIFIED — two-account isolation.** Proving that learner A cannot read learner B's records requires a second signed-in session. Creating one would mean creating a test user, which this phase forbids, and no second account was offered. The check therefore rests on the live single-session evidence plus the scoped-query code path, not on a second live session. **Marked NOT VERIFIED, not passed.**

---

## 7. Security checks — PASS

- Only one unguarded handler exists in `domain.routes.ts`: `router.get('/:slug', getDomainBySlug)`. `GET /` and `GET /:slug/projects` carry `authenticate`, proven live by their 401s.
- No wildcard/public middleware in `app.ts`; `/api/domains` is the only mounted router with an unguarded GET.
- Public response uses the explicit allowlist `name slug description category icon skills technologies difficulty careerRoles -_id`; the live payloads confirm exactly those nine keys and nothing else.
- Pre-existing public routes unrelated to this phase (unchanged): `GET /api/community/posts`, `GET /api/portfolio/:identifier`.
- No token, secret, connection string or credential is printed anywhere in this report; no token was written to disk or to project files.

---

## 8. Regression checks — PASS

| Check | Result |
|---|---|
| `cd server && npm run build` | exit 0 |
| `cd server && npm test` | exit 0 — **102 tests, 102 pass, 0 fail** |
| `cd client && npx tsc --noEmit` | exit 0 |
| `cd client && npm test` | exit 0 — **50 tests, 50 pass** (8 files) |
| `cd client && npm run build` | exit 0 — all routes emitted, including `ƒ /domains/[slug]` |

Both suites were run after the last change in this phase (no source change was made at all), against the live Atlas database for the API tests' isolated test database.

---

## 9. Findings and unresolved risks

1. **Hydration mismatch in the shared dev browser profile (unresolved, dev-only).** In the long-lived default browser profile, `/login` and `/domains/*` showed Next.js's hydration error overlay, and a domain URL was pushed to `/login` by a `ProtectedRoute` effect after the React tree had already unmounted. It did **not** reproduce in a clean incognito profile (pages rendered correctly, no overlay) nor against the production build (which showed the domain error state and stayed on the URL). Cause not established in this verification-only phase; worth a dedicated look because an error overlay over the login form can silently swallow sign-in attempts — which is exactly what happened on the first attempt here.
2. **Production build without `NEXT_PUBLIC_API_URL` fails visibly.** A production build made without that variable renders *"The CodeVerse API address is not configured for this deployment."* on domain pages. Expected by design (`getApiBaseUrl` refuses to guess in production), but a deployment must set it at build time.
3. **No automated coverage for `/api/domains`.** A search of `server/src/__tests__` for domain routes returns no matches, so the public/protected split of this router is still guarded only by this manual verification.
4. **Two-account isolation remains unproven live** (§6).
5. **Signed-in rendering of 15 of 16 domain slugs** was not individually exercised (§5).
6. **Carried over from 7.3.1, unchanged:** `JWT_SECRET` lives in the git-ignored local `server/.env`; no rotation was performed because this phase forbids environment changes.

---

## 10. Boundary compliance

- No source-code change.
- No database writes: no records created, updated or deleted; no test user created.
- No `.env` modification; no secret read back or printed.
- No JWT minting and no temporary token files; the signed-in checks used the browser's own Firebase session.
- No Atlas security change.
- No commit, no push. Phase 7.4 not started.

**Remaining work:** (a) decide on remediating the shared-profile hydration/redirect anomaly, (b) individually verify signed-in rendering across all 16 slugs, (c) run the two-account isolation check with the owner's second account, (d) add automated tests for the `/api/domains` public/protected split.
