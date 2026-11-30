# Explore & Learn — Atlas Verification Report

**Date:** 25 November 2026
**Status:** Atlas deployment **succeeded and was verified end-to-end**, then the connection was lost again when the machine's public IP rotated. One step — *restart persistence against Atlas* — could not be completed.

---

## 1. Verdict

| Question | Answer |
| --- | --- |
| Atlas connection succeeded? | **Yes**, from 15:36 to ~15:41 UTC — seed, validation, API and browser flows all ran against Atlas. |
| Which database is used? | Was **Atlas `codeverse`** for the verification window; is now the **local `codeverse`** (explicit development override), because Atlas stopped accepting this machine's IP again. |
| Categories in Atlas | **8** |
| Resources in Atlas | **158** (158 active, 152 reachable / 6 blocked by validation) |
| Seeding idempotent? | **Yes** — re-run reported `0 new, 158 updated` |
| API verified against Atlas | **Yes** — all seven endpoint groups returned 200 with correct data |
| Browser verified against Atlas | **Yes** — Firebase sign-in, search, bookmark, completion, saved page |
| Survives backend restart on Atlas | **No — blocked.** On restart the IP had rotated and Atlas refused the connection. |
| Remaining blocker | Whitelist the new public IP **27.59.63.35** in Atlas → Network Access |

---

## 2. Timeline

| Time (UTC) | Event | Result |
| --- | --- | --- |
| 15:36:5x | Direct connection test using `.env` URI with DNS workaround | **Connected**, `db=codeverse`, 14 collections, 1 user |
| 15:37 | `seed:resources` against Atlas (via resolver workaround) | **8 categories (8 new), 158 resources new** |
| 15:37 | Atlas contents re-read | 18 collections; 8 categories; 158 resources; per-category split correct |
| 15:37 | Second `seed:resources` run (idempotency) | **0 new, 158 updated** |
| 15:36–15:38 | `validate:resources` against Atlas | 152 reachable / 6 blocked / 0 unreachable, **stored in Atlas** |
| 15:37:24 | Backend started with intended config (no DB override) | **Connected to Atlas**, no fallback warning |
| 15:39:57 | API suite with real Firebase ID token | 8 categories / 158 resources / all endpoints 200 |
| 15:40 | Browser: Firebase sign-in | Account **provisioned in Atlas** (`firebase-account-provisioning created:true`); Atlas users 1 → 2 |
| 15:40:41 | Browser: save + mark complete | Atlas `userbookmarks=1`, `userresourceprogresses=1` (completed) |
| 15:41:35 | **Backend restart** | **Atlas refused the connection; app fell back to local** |
| 15:42 | Fallback server stopped immediately | No fallback left running |
| 15:43–15:44 | Diagnosis | Public IP changed `117.99.192.81` → **`27.59.63.35`**; DNS and TCP still fine; 3 retries refused |
| 15:44 | Backend restarted **explicitly** on local dev DB | Workspace usable; state documented here |

---

## 3. Which database is in use

**During the verification window: Atlas, database `codeverse`.**

**Now: local MongoDB, database `codeverse` on `127.0.0.1:27017`,** started with an explicit `MONGODB_URI` override on the command line. This is a deliberate, documented development setting — **not** the automatic fallback path.

Evidence that the running app really was on Atlas (not inferred):

1. `[Database] MongoDB connection established.` with **zero** occurrences of `Falling back` in the startup log.
2. A Firebase sign-in provisioned a brand-new user row in Atlas and the backend logged `firebase-account-provisioning … created:true`. The same user already existed in the local database, so the row could only have been created in Atlas.
3. `/dashboard/learn/saved` changed from "Completed (1)" to "Nothing saved" the moment the backend moved to Atlas — the local bookmarks were absent, then re-appeared in Atlas after the browser actions.
4. `lastVerifiedAt` on `python-tutorial` was `2026-11-25T15:36:58Z` (the Atlas validation run), not the earlier local value.

---

## 4. Seed result and Atlas contents

`npm run seed:resources` executed through the documented resolver workaround (the local stub resolver refuses SRV queries; see §8.1). No `.env` change, no URI printed:

```
[Seed] Connected for learning resources
[Seed] Categories: 8 (8 new). Resources: 158 new, 0 updated, 158 active in catalogue.
```

Second run, proving idempotency:

```
[Seed] Categories: 8 (0 new). Resources: 0 new, 158 updated, 158 active in catalogue.
```

Atlas contents immediately after seeding (18 collections):

| Collection | Count | Note |
| --- | --- | --- |
| `learningcategories` | **8** | `roadmaps, languages, ai-ml, university-courses, learning-resources, books-documentation, interview-prep, project-ideas` |
| `learningresources` | **158** | 158 active |
| `users` | 1 → 2 | 1 pre-existing + 1 provisioned by the browser sign-in |
| `userbookmarks` | 0 → 1 | created by the browser flow |
| `userresourceprogresses` | 0 → 1 | created by the browser flow |
| `activities` / `chat_histories` | 3 / 1 | unchanged throughout |
| other collections | 0 | unchanged |

Per-category distribution in Atlas (sums to 158):

`ai-ml 25 · books-documentation 14 · interview-prep 11 · languages 30 · learning-resources 20 · project-ideas 10 · roadmaps 25 · university-courses 23`

Sampled document: `{slug: "python-tutorial", title: "The Python Tutorial", source: "sindresorhus/awesome", active: true}`.

Validation state written to Atlas: **152 `reachable`, 6 `blocked`, 0 `unreachable`**.

---

## 5. User-owned data integrity

| Data | Before | After seed/verification | Verdict |
| --- | --- | --- | --- |
| Atlas `users` (pre-existing `ahmad@gmail.com`, role student, created 17 Oct) | 1 | 2 (new row is the browser test account) | Pre-existing row untouched |
| Atlas `activities` / `chat_histories` | 3 / 1 | 3 / 1 | Unchanged |
| Atlas `projects`, `roadmaps`, `roadmaptasks`, `skills`, `domains`, `projectprogresses`, `blueprints`, `codingchallenges`, `codingsubmissions`, `communityposts`, `userskills` | 0 | 0 | Unchanged |
| Local DB `users` / `projects` / `questions` / `skills` | 6 / 6 / 180 / 82 | 6 / 6 / 180 / 82 | Unchanged |
| Local DB bookmarks / progress | 2 / 2 | 2 / 2 | Unchanged |

The seed writes only `learningresources` and `learningcategories` (`$set` on catalogue fields, `$setOnInsert` on `slug`/`active`). The validator writes only the `validation` subdocument. No bookmark, progress, user or XP document was modified, and nothing was deleted in either database.

---

## 6. API verification against Atlas

Authenticated with a **real Firebase ID token** (Identity Toolkit sign-in for the existing test account, using the public web API key from `client/.env.local`; no new account created for this, and the key is client-public by design).

| Check | Result |
| --- | --- |
| `GET /api/health` | 200 `{"status":"ok","database":"connected"}` |
| `GET /api/resources/categories` | 200 — **8** categories, counts sum to **158** |
| `GET /api/resources?limit=12&page=1` | 200 — `total=158`, 12 items |
| `GET /api/resources?q=python` | 200 — **23** |
| `GET /api/resources?difficulty=advanced` | 200 — **35** |
| `GET /api/resources?pricing=paid` | 200 — **1** |
| `GET /api/resources/python-tutorial` | 200 — slug, **6 related**, attribution, `lastVerifiedAt=2026-11-25T15:36:58Z` |
| `GET /api/resources/recommended?domain=frontend` | 200 — **4** items |
| `GET /api/resources/bookmarks` | 200 — caller-scoped (0 before the browser actions) |

---

## 7. Browser verification against Atlas

Real Firebase authentication, desktop viewport:

1. Signed in with the existing Firebase account (`learn.browse.2026@codeverse.test`) — session established through `/session`, and the backend **provisioned the account in Atlas** (`created:true` in the server log).
2. `/dashboard/learn` → search `python` → **23 resources · page 1 of 2**.
3. **Saved** "The Python Tutorial" → card toggled to saved state.
4. **Marked complete** → card button changed `Mark complete` → `Completed`.
5. Atlas confirmed the writes: `userbookmarks=1`, `userresourceprogresses=1` (`status: completed`, `completedAt: 2026-11-25T15:40:41Z`).
6. `/dashboard/learn/saved` → **Completed (1)** with "The Python Tutorial".

Every one of those reads and writes went to Atlas while the backend was running on Atlas.

---

## 8. Restart verification — FAILED (the remaining blocker)

**What happened.** The backend was stopped and restarted with the same intended configuration (no DB override). Startup log:

```
[Database] Primary connection failed (Could not connect to any servers in your MongoDB Atlas cluster. … IP that isn't whitelisted …).
Falling back to local mongodb://127.0.0.1:27017/codeverse
[Database] MongoDB connection established.
```

The fallback was detected within seconds, and the evidence was unambiguous: `/api/resources/python-tutorial` returned `lastVerifiedAt=2026-11-25T15:16:42Z` (a **local** validation timestamp) and `bookmarked=true` (a **local** bookmark). **That server was stopped immediately** — no fallback instance was left serving.

**Root cause: the public IP rotated between the verification window and the restart.**

| Check | Value |
| --- | --- |
| IP whitelisted by the owner | `117.99.192.81` |
| IP during successful verification | `117.99.192.81` |
| IP at restart and afterwards | **`27.59.63.35`** |
| SRV resolution (c-ares → 1.1.1.1) | OK, three shards |
| TCP 27017 to shard | open |
| 3 connection retries with 12 s timeout | all `MongooseServerSelectionError` (refused) |

Nothing about the application changed: DNS still resolves, TCP still connects, credentials are unchanged — Atlas is rejecting an IP that was never added. The network moved; the allowlist did not.

### 8.1 Secondary blocker: the local stub resolver

`dns.getServers()` for Node processes on this machine is `["127.0.0.1"]`, a local stub resolver that answers `A` queries but **refuses SRV queries**, producing `querySrv ECONNREFUSED`. The seed/validation scripts do not override it, so they must be run as:

```bash
cd server
node -e "require('dns').setServers(['8.8.8.8','1.1.1.1']); require('ts-node/register'); require('./src/scripts/seedResources.ts')"
```

`db.ts` already applies the override itself, so the server is unaffected by this particular fault.

---

## 9. What is needed to finish

1. **Add the current IP to Atlas → Network Access**: `27.59.63.35/32`. Because this is consumer broadband that renumbers (it changed within minutes during this session), a `/32` entry will break again; consider the ISP's wider range, or `0.0.0.0/0` for a development cluster only.
2. **Start the backend with the intended configuration** (no override): `cd server && node dist/index.js` and confirm the log has **no** `Falling back` line.
3. **Re-run the restart check**: stop the process, start it again, then confirm `lastVerifiedAt` is the **Atlas** timestamp (`15:36:58Z`), not a local one, and that `/dashboard/learn/saved` still shows the completed resource.
4. Atlas already contains the catalogue, so no re-seed is required — a re-seed is safe anyway (`0 new, 158 updated`).

Expected state after step 2: 8 categories, 158 resources, 2 users, 1 bookmark, 1 progress row.

---

## 10. Risks and recommendations

| # | Item | Severity |
| --- | --- | --- |
| 1 | **`db.ts` falls back to local MongoDB in development with only a console warning.** This incident shows the failure mode precisely: `/api/health` reported `"database":"connected"` while the app was on the *wrong* database. | **High** — recommend making the fallback opt-in via an explicit env flag, and logging the connected database name at boot |
| 2 | **`/api/health` does not name the database.** | Medium |
| 3 | **Dynamic public IP vs static allowlist** will keep breaking Atlas access on this connection. | High for this machine |
| 4 | **`PORT=0` in `server/.env`** is rejected at boot (`[Config] PORT="0" is not a usable port; falling back to 5000`). Harmless today, but the config is wrong. | Low |
| 5 | **Six catalogue URLs return 403 to automated clients** (realpython, OpenCV docs, Codeforces, Linux Journey, O'Reilly DDIA, LeetCode 75) — live for humans, recorded as `blocked`. | Low |
| 6 | The seed/validation scripts lack the DNS override that `db.ts` has. | Medium |

---

## 11. Compliance

- `.env` was **not** modified; only variable names were listed, never values.
- No connection string or credential was printed; error text was redacted before display. The Firebase web API key read from `client/.env.local` is a client-public value and was never printed.
- No data was deleted in Atlas or locally. The only new rows are the catalogue, plus the test user, bookmark and progress row created by the browser verification itself.
- Authentication was not changed: the browser used the normal Firebase sign-in flow, and the backend's existing auto-provisioning path.
- Nothing was committed or pushed.
- The local fallback that appeared on restart was **stopped**, and the currently running backend is bound to the local database **explicitly and on purpose**, as stated in §3.

---

## 12. Bottom line

The Explore & Learn catalogue **is deployed to Atlas and was verified there**: 8 categories, 158 resources, correct per-category split, live URL validation stored, all resource endpoints returning correct data through real Firebase authentication, and browser bookmark/completion writes landing in Atlas.

What is **not** yet proven is **restart persistence on Atlas**, and the cause is entirely outside the application: the machine's public IP changed from the whitelisted `117.99.192.81` to `27.59.63.35` and Atlas refuses it. Add that IP (or a stable range) and the restart check in §9 completes the verification.
