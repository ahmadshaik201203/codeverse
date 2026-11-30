# CodeVerse — Full Application Audit (Phase 2)

**Audit date:** 25 November 2026
**Scope:** `client/` (Next.js 14 App Router), `server/` (Express 5), MongoDB Atlas `codeverse`, Firebase Auth, Gemini.
**Method:** current source read (not the older reports), all checks executed on this machine, browser exercised with a real Firebase session against the running backend on Atlas. No application code was modified.

**Environment during the audit:** API `http://127.0.0.1:5000` connected to Atlas (`databaseName: "codeverse"`, sockets to `34.93.x`/`35.244.x:27017`), client `http://127.0.0.1:3000`.

---

## 1. Executive summary

The application is in materially better shape than the Phase 0 audit described. Every fabricated-data defect that audit listed — invented XP, fake leaderboards, seeded community posts, invented portfolios, hardcoded analytics — has been removed from the current code, and the AI paths now fail honestly instead of returning made-up scores.

What is **not** ready is the **deployed data set**. Atlas holds the Explore & Learn catalogue (8 categories, 158 resources) and users, but **zero domains, projects, skills, roadmaps or community posts**. Every screen that depends on the project catalogue — domains, project library, project detail, blueprint, roadmap, workspace, code review — renders an empty state in the deployed environment even though the code paths are implemented and work against the local database (14 domains, 6 projects, 82 skills, 180 questions).

No P0 (security/data-loss) issue was found in the current code. The open risks are one P1 deployment gap, a set of P2 completeness/consistency issues, and P3 polish.

| Area | Verdict |
| --- | --- |
| Auth (Firebase email/password + Google), onboarding | WORKING |
| Explore & Learn, bookmarks, learning progress | WORKING |
| AI Mentor (7 modes) | WORKING |
| Admin gate | WORKING (server-enforced 403) |
| Domains / projects / blueprints / roadmaps in the deployed DB | BROKEN (no data) |
| Settings / account management | PARTIAL |
| Legal routes | BROKEN (404) |

---

## 2. Inventory

| Item | Count | Evidence |
| --- | --- | --- |
| Frontend routes (`page.tsx`) | **29** | `client/app/**/page.tsx`; `next build` prints 29 routes + `_not-found` |
| API endpoints | **50** | route files under `server/src/routes`, mounted in `server/src/app.ts` |
| Mongoose models | 10 | `server/src/models/*.ts` (User, Project, Domain, Blueprint, Enrollment, LearningResource + 3 catalogue/user models, CommunityPost, XpEvent) |
| Controllers / services / middleware | 15 / 9 / 6 | `server/src/{controllers,services,middleware}` |
| Automated tests | 96 backend + 50 frontend | executed (§10) |

### API endpoints by group

| Group | Count | Routes |
| --- | --- | --- |
| `/api/auth` | 6 | register, login, google, session, me, onboard |
| `/api/domains` | 3 | list, detail, projects-by-domain |
| `/api/projects` | 2 | list, detail |
| `/api/ai` | 2 | generate blueprint, read saved blueprint |
| `/api/mentor` | 2 | ask, verify |
| `/api/evaluator` | 1 | review |
| `/api/portfolio` | 3 | me (get/put), public |
| `/api/gamification` | 4 | leaderboard, stats, activity, award-xp (admin) |
| `/api/analytics` | 2 | radar, summary |
| `/api/community` | 4 | posts (get/post), reply, upvote |
| `/api/progress` | 4 | me, start, task complete, project progress |
| `/api/resources` | 11 | categories, recommended, bookmarks, list, detail, bookmark add/remove, progress, admin create/patch/archive |
| `/api/admin` | 1 | overview |
| `/api/integrations` | 4 | github, interview questions, jobs, articles |
| `/api/health` | 1 | status + databaseName |

---

## 3. Route-by-route results

All routes were requested against the dev server; status codes:

| Route | Status | Notes |
| --- | --- | --- |
| `/` | 200 | marketing page |
| `/demo` | 200 | interactive demo |
| `/login` | 200 | Firebase email/password + Google |
| `/register` | 200 | creates Firebase user, then provisions |
| `/onboarding` | 200 | posts `/auth/onboard` |
| `/dashboard` | 200 | stats from `/gamification/stats` + `/activity` |
| `/dashboard/analytics` | 200 | `/analytics/summary` + `/radar` |
| `/dashboard/admin` | 200 | **403 state verified** for a student account |
| `/dashboard/community` | 200 | `/community/posts` |
| `/dashboard/domains` | 200 | empty on Atlas (0 domains) |
| `/dashboard/interview` | 200 | Stack Exchange integration |
| `/dashboard/leaderboard` | 200 | real users only |
| `/dashboard/learn` | 200 | 158 resources, 8 chips, page 1/14 |
| `/dashboard/learn/saved` | 200 | Completed (1) |
| `/dashboard/learn/[slug]` | 200 | full detail; unknown slug → "Resource not found" |
| `/dashboard/mentor` | 200 | 7 modes |
| `/dashboard/my-projects` | 200 | `/progress/me` |
| `/dashboard/projects` | 200 | empty on Atlas (0 projects) |
| `/dashboard/readiness` | 200 | live Arbeitnow listings |
| `/dashboard/roadmap` | 200 | needs a project |
| `/dashboard/settings` | 200 | device preferences only (§5.16) |
| `/dashboard/skills` | 200 | empty on Atlas (0 skills) |
| `/privacy` | **404** | linked from `client/components/Footer.tsx:52` |
| `/terms` | **404** | linked from `client/components/Footer.tsx:53` |
| `/projects/does-not-exist` | 200 | renders error state client-side |
| `/portfolio/nobody` | 200 | renders "Portfolio not found" |
| dynamic routes (`/domains/[slug]`, `/projects/[projectId]`, …) | 200 | require real ids |

**Broken links:** the footer's Privacy and Terms links lead to 404s — the only genuine dead links found.

---

## 4. Feature-by-feature status

| # | Feature | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Authentication & profiles | **WORKING** | Firebase ID token verified server-side (`auth.controller.ts:115-116`, `services/firebaseIdToken.ts`); `/session` provisions on first sign-in (observed `firebase-account-provisioning created:true`); `/auth/me` returns the user. Profile *editing* is missing (P2). |
| 2 | Dashboard & analytics | **WORKING** | `/gamification/stats` → `{xp:0, level:1, streak:0, badges:[], skills:[]}` for a fresh account (honest zeros, no invented 150 XP); `/analytics/summary` returns empty `weeklyActivity` with `weeklyActivityAvailable:false`. |
| 3 | Domains & skill selection | **BROKEN (deployed)** | `GET /api/domains` → `{"domains":[]}`; Atlas `domains=0`, `skills=0`, while the local DB has 14 and 82. Code and UI are implemented; the deployed data set is not. |
| 4 | Project catalogue & details | **BROKEN (deployed)** | `GET /api/projects` → `{count:0}`; Atlas `projects=0` vs local 6. |
| 5 | AI Blueprint generation | **NOT VERIFIED** | Cannot run: needs a real `projectId` and Atlas has no projects. `POST /ai/project-blueprint` with an unknown id correctly returns `404 NOT_FOUND`. Gateway is real (§6). |
| 6 | Roadmaps & task progress | **NOT VERIFIED** | Depends on project + blueprint (§5). `progress` endpoints exist and are user-scoped. |
| 7 | Explore & Learn (158) | **WORKING** | 8 categories summing to 158, search `python` → 23, filters, detail with 6 related, saved page. |
| 8 | Bookmarks & learning progress | **WORKING** | Bookmark row + completed progress in Atlas; survived a backend restart; bookmarks endpoint `{count:1,items:[…]}`. |
| 9 | AI Mentor & modes | **WORKING** | 7 modes in `services/mentorModes.ts`; live `POST /mentor/ask` → 200 in 3.0 s with a real Gemini reply and the mode echoed back. |
| 10 | Code editor & evaluation | **PARTIAL** | Workspace page exists (`13.5 kB`, sandboxed iframe per Phase 0 review). `POST /evaluator/review` returns an honest 503 when the provider is unconfigured — no invented score (`evaluator.controller.ts:53-60`). A real review could not be run (no project). |
| 11 | Interview preparation | **PARTIAL** | Page is wired to the Stack Exchange integration with loading/error states; not rendered end-to-end in this pass. |
| 12 | Job readiness & listings | **WORKING** | Live Arbeitnow feed: "Showing 2 roles for frontend". UI defect: raw HTML in descriptions (§7 P2-3). |
| 13 | Community | **PARTIAL** | Reads/writes implemented, upvote is unique per user (`upvotePost` uses `upvotedBy: {$ne: userId}`); no browser interaction tested, Atlas has 0 posts. |
| 14 | Portfolio | **WORKING** | Public route renders; unknown username → "Portfolio not found" (no fabricated portfolio); email excluded (`portfolio.controller.ts:10,112`). |
| 15 | Admin dashboard | **WORKING** | Student sees "Administrator access required"; `GET /admin/overview` is `requireRole('admin','faculty')` and reads real counts. |
| 16 | Settings & account management | **PARTIAL** | Only two device-local preferences (reduce motion, smooth scroll) in `app/dashboard/settings/page.tsx`; no profile edit, password change, email change or account deletion, and no logout/reset endpoints. |

---

## 5. Backend & database audit

**Atlas connection:** `{"status":"ok","database":"connected","databaseName":"codeverse"}`, sockets to Atlas shards. No local fallback (`ALLOW_LOCAL_FALLBACK` is off; a failed primary exits).

**Atlas contents:** `users=2, learningresources=158, learningcategories=8, userbookmarks=1, userresourceprogresses=1, activities=3`, and **`domains=0, projects=0, skills=0, roadmaps=0, roadmaptasks=0, communityposts=0, enrollments=0, projectprogresses=0`**.

**Authorization:** every resource route is `authenticate`-gated; admin and leaderboard of writes use `requireRole` which re-reads the role from MongoDB (`middleware/auth.ts`). Portfolio and community reads are public by design. Progress and bookmark endpoints derive the user from the token and never accept a user id, so cross-user access is not expressible.

**Validation:** `middleware/validate.ts` whitelists declared fields with length/enum/array caps and rejects unknown keys (422). AI payloads cap code at 20 000 characters and chat history at 20 messages.

**Rate limiting:** fixed-window in-memory limiter (`middleware/rateLimit.ts`) applied to auth (3 limiters), AI (hourly + daily per user), community writes (10/hour), evaluator, mentor. Headers `X-RateLimit-*` and `Retry-After` are returned. **Single-process only** — counters reset on restart and are not shared across instances.

**Error handling:** central handler, `requestId` on every response, structured access logs, redacted provider errors (`aiGateway.mapProviderError`).

**Persistence after restart:** verified earlier today — backend restarted, reconnected to Atlas with no fallback, 158/8 and the test user's bookmark + completion intact.

**Seeding gap:** only `seed:resources` exists as an npm script. `seedDomains.ts` and `seedProjects.ts` exist but are not wired, and neither has been run against Atlas (they also lack the DNS resolver override that `seedResources.ts` now has).

---

## 6. AI integration audit

| Aspect | Finding |
| --- | --- |
| Configuration | `GEMINI_API_KEY` present; `GEMINI_MODEL` default `gemini-2.5-flash`; key never logged or returned. |
| Gateway | `services/aiGateway.ts` — single entry point, 45 s timeout, retry on 429/5xx/timeout, truncation detected via `MAX_TOKENS`, provider errors mapped to stable codes. |
| Blueprint | Implemented with schema parsing and saved-blueprint retrieval; **not exercised** (no project data in Atlas). |
| Mentor modes | Learn, Debug, Explain, Quiz, Interview, Project help, Career help — each with a distinct system instruction (`mentorModes.ts`). Live call verified. |
| Evaluation | Real prompt with untrusted-content delimiters; honest 503 when unconfigured; JSON schema parsed. |
| Failure handling | Missing key → 503 `AI_UNAVAILABLE`; timeout → 504; rate limited → 429; upstream → 502. **No fake output anywhere.** |
| Fake AI detection | None found. Prior fabrications (`overallScore: 82`, `isPassed: true`) are gone. |

---

## 7. Issues by priority

### P0 — Critical security or data-loss
None identified in current code. Previous critical findings are fixed: Google/phone sign-in now verifies the Firebase ID token (`auth.controller.ts:115`), JWT secret boots fail-fast, CORS is allowlisted, admin is role-gated, XP minting is admin-only.

### P1 — Core functionality broken
1. **Atlas has no domains, projects, skills, roadmaps or questions.** Evidence: direct count on Atlas (`domains=0, projects=0, skills=0, roadmaps=0`) and `GET /api/projects` → `{count:0}`, `GET /api/domains` → `{"domains":[]}`. Local DB has 14/6/82/180. Consequence: features 3, 4, 5, 6 and 10 are unusable in the deployed environment.
   Files: `server/src/scripts/seedDomains.ts`, `seedProjects.ts`, `server/package.json` (no `seed:domains` / `seed:projects` scripts).

### P2 — Important incomplete features
2. **`/privacy` and `/terms` are 404** while linked from `client/components/Footer.tsx:52-53`.
3. **Job descriptions render raw HTML markup.** `app/dashboard/readiness/page.tsx` prints the Arbeitnow `description` field as text, so users see `<div> <h2 class="title">…`.
4. **No account management.** `app/dashboard/settings/page.tsx` only toggles motion/scroll; there is no profile edit, password change, email change, account deletion, session revoke, or even a logout endpoint (`auth.routes.ts` has no `/logout`, `/refresh`, `/forgot-password`).
5. **Rate limiting is per-process.** `middleware/rateLimit.ts` keeps counters in a `Map`; a restart clears them and multiple instances each allow the full quota.
6. **JWT in `localStorage`** (SEC-15, still open). Any XSS yields a 7-day token. Mitigations exist (CSP report-only, sanitised inputs) but no httpOnly cookie/short-lived token design.
7. **Placeholder profile values on provisioned accounts.** `server/src/models/User.ts:66-68` defaults `college: 'Engineering College'`, `department: 'Computer Science'`, `year: '1st Year'`, which the dashboard header then presents as if the user entered them.
8. **Seed scripts not wired/portable.** `seedDomains.ts` and `seedProjects.ts` are not npm scripts and lack the DNS resolver override that `seedResources.ts` has, so they will fail on `mongodb+srv://` on machines like this one.

### P3 — UI/UX
9. `GET /api/projects` returns the entire collection with no pagination (`project.controller.ts`).
10. CSP is report-only (`middleware/security.ts`), so it does not yet block anything.
11. Leaderboard is authenticated but shows every account including test accounts.
12. Internal admin density: `/dashboard/admin` lists projects even when the catalogue is empty, with no guidance to seed.

---

## 8. Fake data and placeholder detection

| Checked | Result |
| --- | --- |
| New-user XP/streak/badges | Clean — stats return zeros; defaults removed |
| Leaderboard fabrication | Clean — real users only |
| Community invented posts | Clean — `community.controller.ts:36` returns an empty list |
| Analytics invented hours/commits | Clean — `weeklyActivity: []`, `weeklyActivityAvailable: false` |
| Portfolio invented projects/identity | Clean — 404 state, email excluded |
| Evaluator invented score | Clean — 503 without provider |
| Blueprint placeholder content | Clean — page states nothing is placeholder |
| Profile defaults | **Found** — `college`/`department`/`year` defaults (P2-7) |

---

## 9. Database & AI status

- **Database:** Atlas `codeverse`, reachable, 18 collections, Explore & Learn fully seeded, user data minimal but consistent. The rest of the content catalogue is unseeded.
- **Authentication data:** 2 users, one pre-existing (`ahmad@gmail.com`, not Firebase-linked) and one Firebase-provisioned.
- **AI:** configured and live for mentor; blueprint/evaluation paths implemented and honest but blocked by missing project data.

---

## 10. Test results (executed)

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `cd server && npm test` | **96 pass / 96**, 28 suites, 0 fail |
| Backend typecheck | `npx tsc --noEmit` | exit 0 |
| Backend build | `npm run build` | exit 0 |
| Frontend tests | `cd client && npm test` | **50 pass / 50**, 8 files |
| Frontend typecheck | `npx tsc --noEmit` | exit 0 |
| Frontend lint | `npx next lint` | "No ESLint warnings or errors" |
| Frontend build | `npm run build` | success, 29 routes |

**Browser checks performed** (real Firebase session, backend on Atlas): admin 403 page, readiness live listings, Explore & Learn 158 resources + search, resource detail 404 state, saved page Completed (1), mobile 390 px layout on `/dashboard/learn` and `/dashboard/projects` (no horizontal overflow, sidebar collapses).

**Not verified in a browser:** community posting, portfolio page for a real user, mentor chat UI (API verified), blueprint/workspace/roadmap end-to-end, interview page rendering.

---

## 11. Mobile responsiveness

- Viewport 390×844: `/dashboard/learn` → 12 cards, `scrollWidth 374` vs `390` (**no horizontal overflow**), hamburger visible, sidebar collapsed.
- `/dashboard/projects` at 390 px → **no horizontal overflow**, filters stack.
- Desktop 1440×900 → 3-column grids, sidebar visible.
- No layout breakage observed; the only mobile concern is that the readiness job cards render long HTML strings, which wrap awkwardly.

---

## 12. Prioritized implementation roadmap

| Order | Work | Why |
| --- | --- | --- |
| 1 | Seed domains, projects, skills and roadmap content into Atlas; wire `seed:domains` / `seed:projects` and add the DNS override | Unblocks features 3–6 and 10 (P1-1) |
| 2 | Add the missing `/privacy` and `/terms` pages (or remove the footer links) | Genuine 404s on a public page (P2-2) |
| 3 | Strip/escape HTML in job descriptions before rendering | Visible defect on a live data source (P2-3) |
| 4 | Account management: profile edit, password change, session/logout, account deletion | Product completeness (P2-4) |
| 5 | Move rate-limit state to a shared store; document single-instance limits | Correctness under scale (P2-5) |
| 6 | Short-lived tokens + refresh, or httpOnly cookie session | XSS impact reduction (P2-6) |
| 7 | Replace placeholder college/department/year defaults with empty values + onboarding prompts | Data honesty (P2-7) |
| 8 | Pagination for `/api/projects`; enforce (not report) CSP | Performance & hardening (P3) |

---

## 13. Compliance

- No application code was modified; no `.env` edited; no secrets or keys printed.
- No data deleted; only read queries plus one AI mentor request (the owner's quota, one short call).
- Nothing committed or pushed.
- The backend was never switched to local MongoDB; it ran on Atlas throughout. The dev server was rebuilt and restored afterwards.

---

## 14. The five most important problems

1. **Atlas is missing the whole project/domain catalogue** (0 domains, 0 projects, 0 skills) — the deployed app's core journey is empty. Fix first.
2. **`/privacy` and `/terms` are 404** but linked in the footer.
3. **No account management** — settings only stores two local UI preferences; no password, email, profile or deletion paths.
4. **Job listings render raw HTML** from Arbeitnow instead of readable text.
5. **Rate limiting is in-memory per process**, so it resets on restart and does not hold across instances.

**Recommended order:** seed the Atlas catalogue → fix the 404 legal pages → sanitise job descriptions → build account management → make rate limiting shared.
