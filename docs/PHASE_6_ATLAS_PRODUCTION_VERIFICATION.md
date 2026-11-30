# Phase 6 — Atlas Recovery & Production Verification

**Date:** 2026-11-26
**Scope:** restore the real MongoDB Atlas environment and re-verify Phase 5 against it.
**Result:** **VERIFIED against Atlas.** The blocker was the client IP missing from the cluster's Network Access list. Once the owner added `27.59.63.219/32`, the backend connected to `codeverse`, the read-only audit ran on real data, and the Phase 5 fixes were re-checked in the browser against Atlas. Nothing was committed or pushed; `.env` was not modified.

---

## 1. Summary

| Section | Outcome |
|---|---|
| 1. Atlas connectivity | **Resolved** — DNS/TCP were always healthy; Atlas was rejecting the IP at TLS |
| 2. Database identity | **Verified** — `databaseName: "codeverse"`, no local fallback, before and after a restart |
| 3. Read-only data audit | **Verified on Atlas** — counts, Phase 4 artefacts, placeholder scan |
| 4. Browser verification | **Verified on Atlas** — sign-in, Settings round-trip, portfolio empty states, legal pages, job text, logout |
| 5. Security / environment | **Verified** — no secret leakage, no fallback, `.env` untouched, auth/ownership untouched |
| 6. Report | This document |

---

## 2. Connectivity: what was wrong and what fixed it

The earlier Phase 6 attempt recorded the full diagnosis; it stands and is summarised here.

| Layer | Before | After the allowlist entry |
|---|---|---|
| Node DNS | `dns.getServers()` → `127.0.0.1`, which refuses SRV/TXT queries (`ECONNREFUSED`); the app's `dns.setServers(['8.8.8.8','1.1.1.1'])` in `config/db.ts` resolves the SRV records correctly | unchanged (the override is what makes `mongodb+srv` work here) |
| TCP 27017 | all three shards connected (34.93.17.249, 34.93.216.164, 35.244.56.252) | unchanged |
| TLS | Atlas answered the ClientHello with `SSL alert 80` (internal error) on TLS 1.2 and 1.3, with and without SNI | **handshake succeeds** |
| Driver | `MongoServerSelectionError` after ~12 s, all three servers `Unknown` | connects in ~2 s |
| Egress IP | 27.59.63.219 | unchanged |

`SSL alert 80` on an Atlas cluster is the documented response to an unlisted source IP; it was not a TLS-configuration, firewall or cluster-paused problem. Adding the single address `27.59.63.219/32` resolved it. No network security was weakened, `0.0.0.0/0` was not added, and `.env` still carries the same Atlas URI.

The machine's local resolver stub is still broken for direct SRV lookups (affects `mongosh`, Compass, and seed scripts without the override). The application is unaffected.

---

## 3. Database identity — verified

Started with the project's own configuration (`node dist/index.js`, no URI override, `ALLOW_LOCAL_FALLBACK` unset):

```
[Database] MongoDB connection established (database "codeverse").
[CodeVerse Server] Listening on port 5000
[CodeVerse Server] CORS allowlist: http://localhost:3000, http://127.0.0.1:3000, ...
```

`GET /api/health`:

```json
{"status":"ok","database":"connected","databaseName":"codeverse","timestamp":"2026-11-26T09:32:12.313Z"}
```

Restarted once more to prove persistence of the configuration, not of a warm socket:

```json
{"status":"ok","database":"connected","databaseName":"codeverse","timestamp":"2026-11-26T09:44:02.263Z"}
```

- No fallback line, no local URI, no `ALLOW_LOCAL_FALLBACK` behaviour. The only "local" string in the log is `localhost` in the CORS allowlist.
- The stale Phase 5 server that had been answering `databaseName: "codeverse_phase5_ui"` on `:5000` was stopped before this run, so no earlier process could be mistaken for Atlas.
- `PORT="0"` in `.env` is unusable, so `env.ts` falls back to 5000 with a warning. Pre-existing config quirk, harmless here, worth fixing in `.env` (not changed).

---

## 4. Read-only data audit (Atlas)

Run with `npx ts-node src/scripts/auditAtlasReadOnly.ts`. The script uses only `listCollections`, `countDocuments`, `findOne`/`find`; it prints the database name first and warns if it is not `codeverse`.

```
databaseName: codeverse

users 2 | domains 14 | projects 6 | blueprints 1 | enrollments 1
userbookmarks 1 | userresourceprogresses 1 | xpevents 0 | activities 3

other collections
learningcategories 8 | learningresources 158 | communityposts 0 | skills 0
projectprogresses 0 | roadmaps 0 | roadmaptasks 0 | chat_histories 1
codingchallenges 0 | codingsubmissions 0 | userskills 0
```

Counts were identical at the end of the session (no records created or deleted).

### Test account and the Phase 4 artefacts

| Field | Value |
|---|---|
| `_id` | `6b0700c0b5ca1d38baed99d3` |
| email | `learn.browse.2026@codeverse.test` |
| username | `learnbrowse2026869` |
| role / xp / level | `student` / 0 / 1 |
| profile | `college=""`, `department=""`, `year=""`, `bio=""` |
| blueprint | `6b070be11418b1f6f6e647d0`, `projectId 6b070a241418b1f6f6e647ca`, created 2026-11-25T16:25:05Z |
| enrollment | `6b070c051418b1f6f6e647d1`, same `projectId`, 1 completed task, created 2026-11-25T16:25:41Z |
| project | `6b070a241418b1f6f6e647ca` — *AI-Powered E-Commerce Platform* (`ai-ecommerce-platform`) |

Both Phase 4 documents exist, belong to the test account, and point at the same project. Nothing else in the account's ownership was touched.

### Placeholder profile values

| Query | Matches on Atlas |
|---|---|
| `college === "Engineering College"` | **0** |
| `department === "Computer Science"` | **0** |
| `year === "1st Year"` | **0** |

No Atlas user record currently holds any of the three values, so there was nothing to preserve or clean. This does not imply the values were invented elsewhere; it only reports the present state. The local `codeverse` DB does contain three `Computer Science` entries from earlier test accounts — those were never modified.

---

## 5. Browser verification (real Atlas session)

Existing test account only, no new account, no Gemini blueprint, no deletions.

| Check | Result |
|---|---|
| Sign in | Succeeded; `POST /api/auth/session` → 200; dashboard "Welcome back, learn.browse.2026", "Level not set · College not set" |
| Settings vs Atlas | Full name `learn.browse.2026`, email read-only `learn.browse.2026@codeverse.test` ("Managed by your sign-in provider."), college/department empty, year "Not provided", bio empty — matches the Atlas record exactly |
| Temporary write | `PATCH /api/auth/me` → 200, `college="Atlas Verification College"`, `department="Atlas Verification Dept"`, `year="2nd Year"`; Atlas `updatedAt 2026-11-26T09:41:09.498Z` |
| Reload | Fields came back from Atlas (`GET /api/auth/me`), not from local state |
| Portfolio with values | Rendered "Atlas Verification College (Atlas Verification Dept)" and "Class of 2nd Year" |
| Fields cleared | `PATCH /api/auth/me` → 200; Atlas back to `""` for all three at `2026-11-26T09:41:56.847Z` |
| Portfolio empty states | "Institution not provided", "Year not provided"; no ` ()` artefact, no leftover verification text; "No verified skills yet", "No shipped projects yet", "No badges yet" |
| `/privacy` | 200, `<h1>` "What CodeVerse stores, and why", 15 `<h2>` sections, no placeholder tokens |
| `/terms` | 200, `<h1>` "Terms of use", 14 `<h2>` sections, no placeholder tokens |
| Job listings | Frontend track: "Showing 0 roles" (board returned none at that moment). Backend track: "Showing 4 roles" — titles, company, plain-text snippet, location, external "View role on Arbeitnow" link. `main` contained 0 `<script>` and 0 `<iframe>`; no element's text contained tag markup; 4 external links resolved to `https:` |
| Logout | Redirected to `/login`; `localStorage` had no token/auth/firebase keys (only `cv:reduce-motion`, `cv:smooth-scroll`) |

### Two environment quirks worth knowing (not Atlas problems)

1. **Hydration failure in the default preview tab.** `/login` logged a React hydration mismatch and the DOM was inert (clicks did nothing) in the shared preview tab; the same URL in a clean incognito tab hydrated with no error and the session worked. The preview browser injects a `Freebuff` node into every page, which is the likely trigger. This predates Phase 6 and is a `next dev`-only symptom; it is not caused by the database change.
2. **One pointer click was not delivered.** Clicking "Save profile" in the settings form produced no click event even for a capture-phase listener (other clicks — nav, track filter, sign out — worked normally). The same React handler was exercised through the form's native submit (`form.requestSubmit()`), which produced the real `PATCH /api/auth/me` → 200 and the Atlas write/clear above. So the handler, authorization, validation and persistence are verified; the pointer gesture on that one button in this panel was not.

---

## 6. Security and environment checks

| Check | Result |
|---|---|
| Atlas still active after backend restart | Yes — `databaseName: "codeverse"` at 09:44:02Z, new process |
| Local fallback | None; `ALLOW_LOCAL_FALLBACK` unset and the log shows a single Atlas connection |
| Secrets in logs | 0 matches for `mongodb+srv://…@`, `JWT_SECRET=`, `GEMINI_API_KEY=`, `password` |
| Secrets in HTTP responses | Health/session/me responses contain ids and status only; no connection string |
| `.env` | Unmodified — 422 bytes, mtime `2026-11-25 21:21:56`, still git-ignored |
| Firebase authentication | Untouched; no auth code changed in Phase 6 |
| Ownership checks | Untouched; `{userId, projectId}` scoping remains as in Phase 5 |
| Domains / projects / project-domain relationships | Untouched; counts identical before and after |
| Records created/deleted | None. The only writes were two `PATCH /me` calls on the existing test account, the second restoring the original empty values |

Files added in Phase 6: `server/src/scripts/auditAtlasReadOnly.ts` (read-only audit) and this report. No application code was modified, so the Phase 5 test results still apply; `tsc --noEmit` passes (exit 0).

---

## 7. What is verified where

**Verified against Atlas (production data):** connection and identity, restart persistence, collection counts, Phase 4 blueprint/enrollment ownership, absence of the three placeholder values, Settings read/write/clear round-trip, portfolio states, legal pages, job listing rendering, logout.

**Verified only against local/test databases (earlier phases):** Phase 5's original browser pass ran on `codeverse_phase5_ui` because Atlas was blocked. Those results are superseded for the pages re-checked above; anything not in §5 (e.g. password-reset email delivery) remains local-only evidence.

**Not verified:** nothing was blocked by network anymore. Not exercised in this phase: Gemini blueprint generation (deliberately out of scope), creating accounts, admin screens, and the concurrency test under real Atlas load (the logic is covered by the Phase 5 API test on an isolated database).

---

## 8. Remaining issues and manual actions

1. **None blocking.** Atlas works from this machine as long as `27.59.63.219` stays in the Network Access list. If the ISP rotates the IP, the same TLS failure returns; re-add the new address (verify with `curl https://api.ipify.org`).
2. **`.env` has `PORT=0`**, so the API silently falls back to 5000 with a warning. Set a real port if you want the configured value to be used. `.env` was deliberately not edited.
3. **Local DNS resolver stub** (`127.0.0.1`) refuses SRV queries; `db.ts` and `seedResources.ts` work around it, `seedDomains.ts` / `seedProjects.ts` do not. Fix the stub or add the same override before seeding from this machine.
4. **Hydration mismatch in the preview browser** on `/login` (see §5.1) — worth a look before any demo that uses the shared preview tab; a normal browser is unaffected in this session's evidence.
5. **Phase 5 follow-ups still open** (from `docs/PHASE_5_PRODUCTION_READINESS.md`): decide the account-deletion policy, publish a real contact address for the legal pages, rotate the test-account password used for verification.
6. **Atlas catalogue is still thin**: `domains 14`, `projects 6`, `learningresources 158`, but `skills 0`, `questions` absent, `roadmaps 0`, `communityposts 0`. Features that depend on them show empty states in the deployed data set — unrelated to this phase, unchanged by it.
