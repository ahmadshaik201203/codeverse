# Phase 4 — Blueprint & Roadmap End-to-End Verification

**Date:** 25 November 2026
**Target:** real Atlas project `ai-ecommerce-platform`
**Test identity:** `learn.browse.2026@codeverse.test` (pre-existing Phase 3 test account)
**Environment:** API `node dist/index.js` on `:5000` → Atlas `codeverse` (no local fallback, `Falling back` count 0), client `next dev` on `:3000`, packaged Chromium preview.

---

## 1. Result summary

| Area | Result |
|---|---|
| Real Gemini call | ✅ 2 calls, `gemini-2.5-flash`, 25.4 s and 20.8 s |
| Blueprint schema validity | ✅ 6 phases / 31 tasks, then 5 phases / 25 tasks after regeneration |
| Atlas persistence | ✅ one upserted document, correct owner, correct project |
| Saved-blueprint reload (API + browser refresh) | ✅ identical payload |
| Survives backend restart | ✅ blueprint and enrolment both reloaded |
| Roadmap derivation | ✅ derived from saved blueprint, no extra AI call |
| Task completion | ✅ one tick recorded; idempotent replay; UI tick persisted across reload |
| Failure handling | ✅ 401 / 404 / 503 / 502 / 504 / 429 all honest, no leakage |
| Cross-user isolation | ✅ by scoped queries + automated isolation test; second live account **not** exercised (see §9) |
| Defect found | ⚠️ regenerated-blueprint progress corruption → **fixed** (§10) |
| Tests / builds | ✅ server 98/98 (28 suites), client 50/50 (8 files), both `tsc` 0, server build 0 |

No `.env` file was modified, no API key was printed, nothing was committed or pushed.

---

## 2. AI Blueprint generation (real call)

The project detail page loads first; the blueprint page prefers a saved blueprint and only calls the model when none exists (`initialLoadFor` ref guards React StrictMode double-invocation).

**Before generation** — `GET /api/ai/project-blueprint/ai-ecommerce-platform` → `404 BLUEPRINT_NOT_FOUND` (costless, no provider call).

**Generation** — `POST /api/ai/project-blueprint {"projectId":"ai-ecommerce-platform"}`

| Field | Value |
|---|---|
| HTTP | `200` in 25 403 ms |
| Provider model | `gemini-2.5-flash` |
| `generated` / `saved` | `true` / `true` |
| Phases | 6 |
| Tasks | 31 |
| Best practices | 6 |
| Architecture | 1 151 chars |

Generated phase titles (first call): Core Data Model & Backend API Foundation · Frontend Product Display & User Interface · Payment Gateway Integration (Stripe) · AI-Powered Product Embeddings & Vector Search · AI-Driven Recommendations & Multi-tenancy Refinement · Deployment, Monitoring (truncated).

Schema contract checks, all passing:
- `architecture` ≥ 20 chars → 1 151 chars, describes Next.js App Router + Express + MongoDB + Gemini + Stripe + Tailwind.
- 2–10 phases → 6.
- 1–15 tasks per phase → 5–6 each.
- Every phase carries non-empty `learningObjectives` **and** `deliverables`.
- Project-relevant technologies present: `Next.js` ✅, `MongoDB` ✅.
- `providerModel` and `generatedAt` returned and stored.

Nothing was hardcoded or substituted: the payload came from the provider and differs between calls (6 phases vs 5 phases on regeneration), which is itself proof the response is model-generated.

---

## 3. Atlas persistence

Query of `codeverse.blueprints` immediately after generation:

```
blueprints = 1
_id=6b070be11418b1f6f6e647d0
user=learn.browse.2026@codeverse.test
project=ai-ecommerce-platform
model=gemini-2.5-flash  phases=6  tasks=31
generatedAt=2026-11-25T16:25:05.554Z
```

- Ownership: `userId` is the test learner's `_id`; `projectId` resolves to the `ai-ecommerce-platform` project document.
- Only one document exists — the model's unique `{userId, projectId}` index is behaving as intended.

**Reload without a new AI call** — `GET /api/ai/project-blueprint/ai-ecommerce-platform` → `200`, `saved=true`, `generatedAt` unchanged, and the blueprint body is **byte-identical** to the generation response.

**Browser refresh** — `/projects/ai-ecommerce-platform/blueprint` renders the saved document: badge `SAVED AI BLUEPRINT`, `SAVED NOV 25, 2026 · GEMINI-2.5-FLASH`, full architecture prose, all phases with objectives / task buttons / deliverables, and the engineering best-practices list. Network log shows only `GET /api/ai/project-blueprint/...` — **no** `POST` regeneration, so loading a saved blueprint costs no quota.

**Backend restart** — API killed (PID 19060) and restarted from `dist/`; after restart `GET` still returns 5 phases with the same `generatedAt` `2026-11-25T16:26:23.186Z`. Persistence is verified by an actual restart, not assumed.

---

## 4. Roadmap generation

The roadmap is **derived**, not AI-generated: `buildRoadmap()` maps `Blueprint.steps` into phases/tasks and joins `Enrollment.completedTasks`. No second Gemini call is made for the roadmap — correct, since the blueprint already contains the phased plan.

| Call | Result |
|---|---|
| `GET /api/progress/ai-ecommerce-platform` (before enrolment) | `200`, `enrolled=false`, `hasBlueprint=true`, 6 phases, 31 tasks, 0 completed |
| `POST /api/progress/start` | `200`, `enrolled=true`, 6 phases, 31 tasks |
| After regeneration (5-phase blueprint) | 5 phases, 25 tasks — roadmap mirrors the blueprint exactly |

Phase 0 rendered as `Phase 1: Core Data Model & Backend API Foundation` with 5 tasks, matching the stored blueprint. Relationships are correct: the roadmap is scoped by `{userId, projectId}` and reads only the signed-in learner's blueprint.

Browser: `/dashboard/roadmap` lists `AI-Powered E-Commerce Platform · 0/25 tasks · 0%` with an "Open roadmap" action; the blueprint page exposes "Open active roadmap".

---

## 5. Task progress

One task was completed deliberately (nothing is auto-completed; no XP is awarded for roadmap ticks by design).

| Step | Result |
|---|---|
| `POST /api/progress/tasks/complete {phaseIndex:0, taskIndex:0}` | `200`, `duplicate=false`, `1/25`, `3%` (`1/31`, `3%` on the 6-phase blueprint), status `active` |
| Identical replay | `200`, `duplicate=true`, still `1/25` — no double counting |
| `GET /api/progress/...` | `1/25`, `completedTaskKeys=["0:0"]` |
| `GET /api/progress/me` | count 1 |
| UI click (browser) | progress line `4% · 1/25`, button `aria-pressed=true` |
| UI reload | still `4% · 1/25`, still pressed → persisted |
| Atlas `enrollments` | 1 document, owner `learn.browse.2026@codeverse.test`, 1 entry `{key:"0:0", text:"Initialize a new Next.js project…"}` |
| Atlas `xpevents` | 0 — roadmap ticks minted nothing |
| After backend restart | `enrolled=true`, stored keys intact |

---

## 6. Failure handling

| Case | Method | Observed |
|---|---|---|
| Missing Gemini configuration | second instance `PORT=5099 GEMINI_API_KEY= node dist/index.js` | `503 AI_UNAVAILABLE` — "Blueprint generation is unavailable because the AI provider is not configured. No blueprint was generated." Mentor route likewise `503`. No template/fake blueprint was returned. |
| Unauthorized (no token) | `POST /api/ai/project-blueprint` | `401 UNAUTHORIZED` |
| Invalid / unknown project | `POST {"projectId":"does-not-exist"}` | `404 NOT_FOUND` "Project not found." |
| No saved blueprint | `GET /api/ai/project-blueprint/rag-document-chat` | `404 BLUEPRINT_NOT_FOUND` |
| Completing a task with no blueprint | `POST /api/progress/tasks/complete` on `rag-document-chat` | `404 BLUEPRINT_NOT_FOUND` "Generate this project's blueprint before…" |
| Invalid fabricated coordinates | `phaseIndex:9/0.5`, `taskIndex:9` | `422 VALIDATION_ERROR` (covered by existing suite, re-run green) |
| Invalid Blueprint response | mocked provider output | `502 AI_INVALID_RESPONSE`; nothing persisted |
| Gemini timeout | `AbortError` mapping | `504 AI_TIMEOUT` |
| Provider rate limit (429) | `mapProviderError` | `429 AI_RATE_LIMITED`, retries with backoff |
| App rate limits | `ai.routes.ts` | hourly 20 / daily 200 per authenticated user (`AI_RATE_LIMIT_PER_HOUR`, `AI_RATE_LIMIT_PER_DAY`), `429 RATE_LIMITED` — verified by existing limiter test, **not** hammered live (would burn quota) |
| Duplicate generation | second `POST` | `200`, `generatedAt` advanced, `blueprints` count stayed **1** (upsert, unique index) |
| Upstream error hygiene | existing suite | provider text is sanitised; no key material or stack traces in the response body |

Error bodies carry a `requestId` and a human message; no provider detail or key was exposed in any response inspected.

---

## 7. Gemini calls and quota impact

| # | Purpose | Model | Latency | Outcome |
|---|---|---|---|---|
| 1 | Initial blueprint for `ai-ecommerce-platform` | `gemini-2.5-flash` | 25.4 s | 6 phases / 31 tasks, saved |
| 2 | Duplicate-generation check (upsert behaviour) | `gemini-2.5-flash` | 20.8 s | 5 phases / 25 tasks, overwrote same document |

**2 calls total** for the whole phase. No rate-limit or timeout test was executed against the live provider, precisely to avoid wasting quota and blocking later work. Hourly ceiling is 20 and daily 200 per user, so usage is well inside limits.

---

## 8. Defect found and fixed

**Symptom.** After regenerating a blueprint the roadmap reported a completed task that did not exist. First blueprint task `0:0` was *"Define MongoDB schemas for `Product`, `User`, `Order`, and `Tenant`…"* and was ticked during testing; regeneration put *"Initialize a new Next.js project using the App Router…"* at the same coordinates. Because `Enrollment.completedTasks` keys completions by position **only**, the new task inherited the old tick — progress claimed 1 completed task that the learner never did.

A second, worse consequence: the stale key made the new task **permanently un-tickable**. `completeTask` treats "key already present" as a duplicate, so clicking the regenerated task `0:0` returned `duplicate: true` and nothing was recorded, forever.

**Root cause.** Completion identity was positional (`"phase:task"`), while a regenerated blueprint is free to put different work at the same coordinates. The stored record already carries the task `text`, but the comparison ignored it.

**Fix** (`server/src/controllers/progress.controller.ts`, two small changes):

1. `buildRoadmap` now marks a task completed only when the stored completion matches **both** coordinates and the exact task text (`completed.get(key) === text`), so a regenerated blueprint can never inherit an unrelated tick. `progressOf` therefore reports the truth.
2. Before the conditional push, `completeTask` pulls a stale entry for the same key whose text differs (`$pull: { completedTasks: { key, text: { $ne: task } } }`). The learner's record for work that no longer exists is removed and replaced by the new tick; matching completions are untouched, so the idempotency guarantee is preserved.

No schema migration, no auth or database-security change, no UI change; other users' documents are unaffected because every operation is still scoped by `{userId, projectId}`.

**Verified after the fix:** regenerating then reading gives `0/25` instead of a phantom `1/25`; ticking the regenerated task `0:0` through the UI records `duplicate=false`, `1/25`, stores the new text `"Initialize a new Next.js project…"` (single entry, no duplicates), and survives reload and restart. Before the fix the same click was a silent no-op.

---

## 9. Ownership and authorization

- Every blueprint mutation uses `Blueprint.findOneAndUpdate({userId, projectId})`; every progress read/write uses `{userId, projectId}` from the authenticated session, never from the request body.
- `POST /api/progress/tasks/complete` validates coordinates against the **saved** blueprint and returns `422` for fabricated indexes; the client cannot supply a task list or a completion count (existing suite re-run green).
- `userId` in Atlas on both created documents is the test learner; the second Atlas user (`ahmad@gmail.com`) owns none of these documents and no document was created for them.
- **Not exercised live:** a true second-account HTTP request against this blueprint. That account has no Firebase credential, and creating a new account was out of scope under "use only the existing test account". Isolation is covered instead by the `isolation between learners` API test (green) and by the scoped queries above. This is the one authorization check that rests on tests + code review rather than a live second session.

---

## 10. Tests and builds

| Check | Result |
|---|---|
| Server `tsc --noEmit` | 0 |
| Server test suite | **98/98 pass, 28 suites** (was 96 before this phase) |
| New regression tests | 2 (see below) |
| Server `npm run build` | 0 |
| Client `vitest run` | 50/50 pass, 8 files |
| Client `tsc --noEmit` | 0 |

New tests in `server/src/__tests__/phase-c.api.test.ts`:
1. *does not tick new work when a regenerated blueprint reuses a completed position* — after replacing the blueprint, progress reports `0/4`, the new task is not completed, and the learner's record is preserved rather than deleted.
2. *lets a task be ticked again once a regenerated blueprint replaces its work* — re-ticking the same coordinates records the new text (`duplicate=false`, `1/4`), keeps exactly one entry, and a further replay stays `duplicate=true`.

---

## 11. UI verification (browser, real Firebase session)

Session had expired and redirected to `/login`; re-authenticated through the real form with the test account, then verified:

- `/projects/ai-ecommerce-platform/blueprint` — saved blueprint, all 5 phases, 25 task buttons, progress bar; network shows only GETs (no regeneration).
- `/dashboard/roadmap` — project card with `0/25 tasks · 0%` and "Open roadmap".
- Task tick → `1/25`, pressed state; reload → still `1/25` pressed.
- Mobile 390×844: blueprint page 5 phases, `scrollWidth` 374 vs 390 — no horizontal overflow; roadmap page likewise.
- Console: the only errors (`400`, two `401`) came from the expired-session window before re-login; the live page's requests are all `200`. A `NEXT_PUBLIC_API_URL` fallback warning is expected in local dev.

---

## 12. Test documents created (ownership inventory)

| Collection | Document | Owner | Purpose |
|---|---|---|---|
| `blueprints` | `6b070be11418b1f6f6e647d0` (`ai-ecommerce-platform`, `gemini-2.5-flash`) | `learn.browse.2026@codeverse.test` | the verified blueprint; regenerated once in place |
| `enrollments` | one document for `ai-ecommerce-platform` | `learn.browse.2026@codeverse.test` | one completion at `"0:0"` (the new task text) |

Nothing else was created: `xpevents=0`, no badge awarded (project not finished), no `activities` entry (ticks award no XP). Baseline collections were untouched — `users=2`, `projects=6`, `domains=14`, `learningresources=158`, `learningcategories=8`, `userbookmarks=1`, `userresourceprogresses=1`, `activities=3`, `chat_histories=1`. No Atlas document was deleted or reset.

If these test artefacts should not stay, they are the two documents listed above; removing them is a separate, user-approved action.

---

## 13. The two unresolved project→domain relations

Investigated in code and data; both left **unchanged**, as instructed.

- `server/src/scripts/seedProjects.ts` declares `domainSlug: 'cloud-computing'` for **Scalable Microservices Gateway** and `domainSlug: 'cybersecurity'` for **Defensive Firewall & Traffic Analyzer**.
- Neither domain exists in Atlas. The seeded domain taxonomy is: `artificial-intelligence`, `machine-learning`, `deep-learning`, `generative-ai`, `llms`, `nlp`, `computer-vision`, `data-science`, `data-analytics`, `data-engineering`, `business-intelligence`, `full-stack-development`, `mobile-app-development`, `desktop-development`.
- Consequence in data: both project documents have **no `domainId` at all** (not a dangling ObjectId). The seed script resolves the slug, warns, and stores the project without the relation — which is why the API cannot link them to a domain page.

**Recommendation (needs approval before any change).** The cleanest model-level decision, in order of preference:

1. **Add the two missing domains** (`cloud-computing`, `cybersecurity`) as first-class entries with real descriptions, learning resources and the two projects re-pointed at them. Both are legitimate curriculum areas and already have project content; this preserves the authoring intent instead of distorting it.
2. If the taxonomy must stay at 14 AI/software-engineering domains, re-classify deliberately — `scalable-microservices-gateway` → `full-stack-development` (it is a backend/infra system-design project) and `defensive-firewall` has **no honest** home in the current list; it would need option 1 or retirement.
3. Do **not** invent a placeholder domain or leave the relation half-written with a fabricated `domainId`.

Because option 2 has no truthful destination for the security project, option 1 is recommended. Until then, both projects remain reachable by slug but show no domain breadcrumb — cosmetic and non-breaking.

---

## 14. Files changed

| File | Change |
|---|---|
| `server/src/controllers/progress.controller.ts` | Completion identity now includes task text on read (`buildRoadmap`) and stale entries are replaced on write (`completeTask`). |
| `server/src/__tests__/phase-c.api.test.ts` | Two regression tests for regenerated-blueprint progress. |
| `docs/PHASE_4_BLUEPRINT_ROADMAP_VERIFICATION.md` | This report. |

No client source file, `.env`, seed data or schema was modified.

---

## 15. Remaining blockers and honest gaps

1. **Live cross-user HTTP check** not performed (no credential for a second account); covered by the isolation test and scoped queries instead.
2. **Live rate-limit / timeout behaviour** against Gemini not exercised — deliberately, to protect quota. Error mapping is covered by unit tests.
3. **Orphan project→domain relations** await a product decision (§13).
4. The `blueprints` document currently holds the **regenerated** (5-phase) blueprint; the original 6-phase version was overwritten by the duplicate-generation test. This is expected upsert behaviour, but it means the project's blueprint is the second generation.
5. Client bundle check and full client build were not re-run because no client file changed; `vitest` and `tsc` were run and are green.
