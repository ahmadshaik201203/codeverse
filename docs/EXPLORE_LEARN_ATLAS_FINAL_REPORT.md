# Explore & Learn — Final Atlas Deployment Report

**Date:** 25 November 2026
**Result:** Atlas deployment **verified complete**, including restart persistence. The database fallback is now opt-in, the connected database is logged and exposed by `/api/health`, and the seed/validation scripts resolve Atlas SRV records on their own.

---

## 1. Verdict

| Requirement | Result | Evidence |
| --- | --- | --- |
| Atlas reachable from the backend environment | **Yes** | Connected, `db=codeverse`, egress IP `27.59.63.35` |
| Backend started without a local override | **Yes** | `env -u PORT node dist/index.js`, no `MONGODB_URI` set |
| Startup log shows Atlas, no local fallback | **Yes** | `[Database] MongoDB connection established (database "codeverse").`, `grep -c "Falling back"` → `0` |
| Local fallback is opt-in | **Yes** | `ALLOW_LOCAL_FALLBACK` (default `false`), refuses to fall back otherwise |
| Connected database logged at startup | **Yes** | `(database "codeverse")` in the boot line |
| Database name in `/api/health` | **Yes** | `{"status":"ok","database":"connected","databaseName":"codeverse"}` |
| Backend restart reconnects to Atlas | **Yes** | Restart log identical, sockets to Atlas shards, no fallback |
| Atlas still holds 8 categories / 158 resources | **Yes** | `categories=8 resources=158` after restart |
| Test user's bookmark + completion survive restart | **Yes** | `bookmarked=true`, `progress.status=completed`, `completedAt=2026-11-25T15:40:41.406Z` |
| Browser works with real Firebase auth | **Yes** | `learn.browse.2026`, 158 resources, Saved page shows Completed (1) |
| Seed/validation scripts resolve Atlas SRV | **Yes** | `npm run seed:resources` (no workaround) → `0 new, 158 updated` against Atlas |
| Invalid `PORT=0` config | **Investigated** | Not in `.env` (it is `PORT=5000`); comes from the ambient shell env — see §7 |

---

## 2. Which database is in use

**Atlas, database `codeverse`**, using the existing `MONGODB_URI` from `server/.env`. No override was passed.

Three independent proofs, because the database *name* is the same locally and on Atlas:

1. **Startup log** names the database and contains no fallback line.
2. **Socket targets** of the API process are Atlas shards, not loopback:

   ```
   34.93.17.249:27017
   34.93.216.164:27017
   35.244.56.252:27017
   ```

   There is no `127.0.0.1:27017` connection from the API process.
3. **Data only Atlas has**: `lastVerifiedAt = 2026-11-25T15:36:58.409Z` (the Atlas validation run) and the bookmark/completion created in Atlas at `15:40:41Z`. The local database still carries its older `2026-11-25T15:16:42.486Z` timestamps.

---

## 3. Code changes

### 3.1 Opt-in local fallback — `server/src/config/db.ts`, `server/src/config/env.ts`

`env.ts` gained a boolean reader and a guarded flag:

```ts
allowLocalFallback: !isProduction && readBool('ALLOW_LOCAL_FALLBACK', false),
```

`db.ts` no longer falls back on its own:

```ts
try {
  await mongoose.connect(env.mongoUri, options);
} catch (error) {
  if (!env.allowLocalFallback) throw error;
  console.warn(
    `[Database] Primary connection failed (${(error as Error).message}). ` +
      `ALLOW_LOCAL_FALLBACK is set, so this development process is using local ` +
      `${DEV_FALLBACK_URI} instead of the configured database.`
  );
  await mongoose.connect(DEV_FALLBACK_URI, options);
}
```

The exit path is the existing one in `index.ts` (`[Startup] Fatal: …` then `process.exit(1)`), so a failure now stops the server instead of quietly serving the wrong data. Production can never enable the flag.

### 3.2 Database name in logs and health — `db.ts`, `server/src/app.ts`

```ts
export const getDbName = (): string => mongoose.connection.db?.databaseName ?? 'unknown';
console.log(`[Database] MongoDB connection established (database "${getDbName()}").`);
```

`/api/health` now returns:

```json
{"status":"ok","database":"connected","databaseName":"codeverse","timestamp":"…"}
```

### 3.3 DNS resolver in the scripts — `seedResources.ts`, `validateResources.ts`

Both scripts now apply the same override `db.ts` uses, immediately after `dotenv.config()`:

```ts
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Non-fatal: some environments forbid changing DNS servers.
}
```

Proof it works: `npm run seed:resources` with no wrapper connected through the SRV URI and reported `0 new, 158 updated`; Atlas documents carry `updatedAt = 2026-11-25T15:56:42.738Z` while the local copies still show `15:16:42.486Z`.

### 3.4 `.env.example`

Documents the new flag (`# ALLOW_LOCAL_FALLBACK=true`, commented out) so the fallback is discoverable and off by default.

---

## 4. Startup and restart evidence

Startup (no DB override):

```
◇ injected env (5) from .env
[Database] MongoDB connection established (database "codeverse").
[CodeVerse Server] Listening on port 5000
[CodeVerse Server] CORS allowlist: http://localhost:3000, http://127.0.0.1:3000, …
```

`grep -c "Falling back"` → **0**.

The server was then stopped (PID 15876) and started again. The second boot log is byte-for-byte the same shape, `grep -c "Falling back"` → **0**, sockets back on the three Atlas shards, and:

```json
{"status":"ok","database":"connected","databaseName":"codeverse","timestamp":"2026-11-25T15:54:41.842Z"}
```

### 4.1 Fallback behaviour proven both ways

With an unreachable primary and **no** flag:

```
[Startup] Fatal: connect ECONNREFUSED 127.0.0.1:59999
```

…and **no listener** on the chosen port afterwards. With `ALLOW_LOCAL_FALLBACK=true`:

```
[Database] Primary connection failed (connect ECONNREFUSED 127.0.0.1:59999).
ALLOW_LOCAL_FALLBACK is set, so this development process is using local
mongodb://127.0.0.1:27017/codeverse instead of the configured database.
[Database] MongoDB connection established (database "codeverse").
```

The switch is now explicit, loud, and names both databases.

---

## 5. Atlas contents after restart

| Collection | Count |
| --- | --- |
| `learningcategories` | **8** |
| `learningresources` | **158** (158 active) |
| `users` | 2 (pre-existing `ahmad@gmail.com` + Firebase test account) |
| `userbookmarks` | 1 |
| `userresourceprogresses` | 1 — `status: completed`, `completedAt: 2026-11-25T15:40:41.406Z` |

Validation state on Atlas: 152 `reachable`, 6 `blocked`, 0 `unreachable`.

No document was deleted or rewritten by this verification; the only writes were the idempotent seed (`$set` on catalogue fields) and the validation subdocument.

---

## 6. API verification (Atlas, real Firebase ID token)

| Endpoint | Result |
| --- | --- |
| `GET /api/health` | 200 — `databaseName: "codeverse"` |
| `GET /api/resources/categories` | 200 — 8 categories, counts sum **158** |
| `GET /api/resources?limit=12&page=1` | 200 — `total=158`, 12 items |
| `GET /api/resources?q=python` | 200 — **23** |
| `GET /api/resources?difficulty=advanced` | 200 — **35** |
| `GET /api/resources?pricing=paid` | 200 — **1** |
| `GET /api/resources/python-tutorial` | 200 — `bookmarked=true`, `progress.status=completed`, `startedAt/completedAt=2026-11-25T15:40:41.406Z`, `lastVerifiedAt=2026-11-25T15:36:58.409Z`, 6 related |
| `GET /api/resources/recommended?domain=frontend` | 200 — 4 items |
| `GET /api/resources/bookmarks` | 200 — `{"count":1,"items":[{"slug":"python-tutorial", …}]}` |

Authentication used the app's real path: Firebase email/password sign-in → Firebase ID token → `Authorization: Bearer`, which the middleware verifies against `securetoken.google.com`.

---

## 7. Notes, limitations, remaining risks

1. **`PORT=0` is not a project misconfiguration.** `server/.env` contains `PORT=5000`. The value that triggered `[Config] PORT="0" is not a usable port; falling back to 5000.` comes from the **ambient shell environment** (`env` shows `PORT=0`), which dotenv deliberately does not override. The app already degrades safely to 5000, so no project file was changed; the fix belongs to the machine's environment (unset `PORT` for the process), and the backend is now started with `env -u PORT` so `.env` applies.
2. **The public IP is dynamic.** It moved `117.99.192.81 → 27.59.63.35` during the previous session and the cluster is now whitelisted for the current address. If it changes again, Atlas will refuse connections and — with the new behaviour — the server will **exit** with `[Startup] Fatal` rather than fall back. Consider a stable egress IP or the ISP's range (not `0.0.0.0/0`).
3. **Six catalogue URLs answer 403 to automated clients** (realpython, OpenCV docs, Codeforces, Linux Journey, O'Reilly DDIA, LeetCode 75). They are live for humans and recorded as `blocked`, never `reachable`.
4. **`validate:resources` rewrites `lastVerifiedAt`** for all 158 entries each run. Expected, not user data.
5. The client was not changed, so no client build/test was re-run; the browser checks exercised the running dev server.

---

## 8. Checks run

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | exit 0 |
| Production build | `npm run build` | exit 0 |
| Backend tests | `npm test` | **96/96 passing, 28 suites** |
| Seed (fixed script, no workaround) | `npm run seed:resources` | `8 (0 new) · 0 new, 158 updated` against Atlas |
| Fallback refusal | bad `MONGODB_URI`, no flag | `[Startup] Fatal`, no listener |
| Fallback opt-in | bad `MONGODB_URI`, `ALLOW_LOCAL_FALLBACK=true` | explicit warning + local connection |
| Restart | stop + start, no override | Atlas, no fallback, data intact |

---

## 9. Compliance

- No secret or connection string was printed; error text was redacted. The Firebase web API key read from `client/.env.local` is a client-public value and was never echoed.
- `.env` was not altered (its `PORT` was already `5000`; only `.env.example` gained a documented, commented-out flag).
- No user data was modified or deleted; the only new rows are those this verification created earlier in Atlas.
- Authentication was not changed.
- Nothing was committed or pushed.
- No silent fallback: the behaviour is opt-in and the running backend is on Atlas.

---

## 10. Bottom line

Explore & Learn is **deployed and verified on Atlas**: 8 categories, 158 resources, all resource endpoints correct under real Firebase authentication, bookmarks and completion persisted, and **persistence confirmed across a backend restart** with the connection proven by socket targets and database timestamps. The local-fallback hazard that caused the earlier false "connected" report is closed — the application either connects to the configured database or refuses to start.
