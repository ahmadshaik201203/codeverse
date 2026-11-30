# Public APIs — Cache Isolation Fix Report

**Scope:** the server-side cache in front of the four public-API integrations
(GitHub repository search, Stack Overflow interview questions, Arbeitnow job
board, dev.to articles).

**Defect:** two different searches could read the same cache entry, so a user
asking for one topic could receive results fetched for another.

**Status:** fixed, covered by regression tests, and verified in a browser with a
real Firebase session. No application behaviour outside the cache layer changed.

---

## 1. Root cause

The cache keys were ad-hoc template strings built independently inside each
provider function, and cached values were blind casts.

1. **Sentinel values collapsed distinct queries.** The dev.to key was
   `` `articles:${tag || 'top'}` ``. An empty tag (global feed) and the literal
   tag `top` produced the identical key `articles:top`, so one feed answered for
   the other. This was a live, reachable collision, not a theoretical one.
2. **Delimiter-based concatenation was ambiguous.** Keys joined fields with `:`
   without escaping, so values containing the delimiter could forge additional
   fields and alias a different query (for example a technology string holding
   `:` plus what looked like a limit).
3. **No notion of scope.** Every entry was implicitly "shared by everyone", and
   there was no mechanism to keep a personalized response from being served to a
   different caller.
4. **No validation on read.** `readCache` returned `value as T[]`. A truncated,
   malformed, or wrong-shaped entry was served as if it were the requested data,
   and nothing checked that the shape matched the requested resource.

Adding a random suffix to the key would have hidden (1) for one request and
broken (2)–(4) entirely, so the key generation itself was replaced.

## 2. What changed

### Files changed

| File | Change |
| --- | --- |
| `server/src/services/externalApis.ts` | New structured key builder, scoped + validated cache read/write, per-provider query shapes, test seams. All four getters rewired. |
| `server/src/__tests__/integrations.test.ts` | Upstream stub gained `echo` modes (the response echoes the query, so a shared entry is *visible*, not just suspected); 11 new cache tests; the rate-limit test now proves a cache hit still consumes the limiter. |
| `client/**` | **Unchanged.** No frontend code, Firebase auth, MongoDB roles, `.env` secrets, or existing integrations were modified. |

### Key strategy

```ts
export type CacheScope = 'public' | { userId: string };

buildCacheKey({ provider, resource, params, scope = 'public' })
// => v2|github|repository-search|public|includeArchived=false&includeForks=false&limit=3&...
```

* **Segments:** `version | provider | resource | scope | sorted params`.
  `encodeURIComponent` escapes every delimiter the key uses (`|`, `&`, `=`), so
  a parameter value cannot forge a segment or an extra parameter.
* **Deterministic:** parameters are sorted by name, so the same request always
  produces the same key regardless of object construction order.
* **Complete:** every parameter that can change the response is in the key.
  Per provider, the upstream query shape is now a single constant
  (`GITHUB_SEARCH`, `STACK_SEARCH`, `DEVTO_TOP_DAYS`) used to build **both** the
  upstream URL and the key, so URL and key cannot drift apart.
  * GitHub: `technology`, `limit`, `sort`, `order`, `minStars`, `searchFields`,
    `includeForks`, `includeArchived`.
  * Stack Overflow: `tag`, `limit`, `sort`, `order`, `site`, `filter`.
  * Arbeitnow: `role`, `limit`, `match` (`track-synonyms` vs `tokens`), `sort`.
  * dev.to: `tag`, `limit`, `top`.
* **Normalized once, used twice.** Query text is trimmed, whitespace-collapsed
  and lowercased a single time; that same value feeds the key *and* the upstream
  request. Two spellings cannot share a key while querying differently.
* **No secrets in keys.** Scope is the internal user id. Firebase ID tokens,
  JWTs, passwords and API tokens are never part of a key.

### Isolation and correctness on read

* Entries store `{ value, expiresAt, scope }`. A read is a hit only if the entry
  is unexpired, its scope equals the requested scope, **and** its value passes
  the per-resource type guard (`isGithubList`, `isQuestionList`, `isJobList`,
  `isArticleList`). Anything else is deleted and treated as a miss.
* All four endpoints are public, non-personalized data, so they use
  `scope: 'public'`. The `user:` scope path is implemented and proven at key
  level, plus behaviourally: an entry seeded under a user scope cannot satisfy a
  public read.
* Failures never create an entry (rate limits, upstream 5xx, timeouts,
  malformed bodies). Preserved unchanged: TTLs (GitHub 15 min, Stack Overflow
  60 min, Arbeitnow 30 min, dev.to 30 min), the 8 MB body ceiling,
  `AbortController` timeouts, and the per-user 60/hour limiter which runs
  *before* the handler, so a cache hit never bypasses it.

## 3. Test evidence

`cd server && npm test` — **73 passed, 0 failed** (was 62 before this change; 11
added).

Cache-specific cases (each uses distinct users and distinct parameters):

| Requirement | Test |
| --- | --- |
| Identical searches reuse one entry | `reuses one entry for identical public searches` (upstream hit once) |
| React vs Python never share | `keeps React and Python repository searches in separate entries` (echoed results differ) |
| Job tracks stay separate | frontend vs backend roles → 2 upstream calls, different titles |
| Pagination is part of the key | `limit=2` vs `limit=5` → 2 upstream calls |
| Stack Overflow topics stay separate | `javascript` vs `python` → 2 upstream calls |
| Empty tag vs literal `top` tag | global feed and `?tag=top` are 2 upstream calls (the original collision) |
| User-ID isolation | user A's scoped entry is not served to user B or to a public read |
| Cache hit does not bypass auth | seeded entry + no token → **401**, body has no data |
| Cache hit does not bypass rate limits | second identical request is a hit **and** still consumes the limiter |
| Failures are not cached | 429 upstream → 0 entries, next request actually refetches |
| Expiry refreshes | injectable clock past TTL → entry deleted, upstream refetched |
| Malformed entry rejected | seeded wrong-shape value → treated as a miss, refetched |

Other checks (all exit code 0):

| Command | Result |
| --- | --- |
| `server: npx tsc --noEmit` | 0 errors |
| `server: npm run build` | success |
| `client: npx tsc --noEmit` | 0 errors |
| `client: npm test` | 43 passed (7 files) |
| `client: npm run lint` | no warnings or errors |
| `client: npm run build` | success (all routes compiled) |

## 4. Browser verification

**Real, not mocked:** signed in through the Firebase client SDK against the real
Firebase project (`POST identitytoolkit.googleapis.com/v1/accounts:lookup` →
200), then `POST /api/auth/session` → 200 against the local API and MongoDB. The
account is `login.check.2026@codeverse.test`. No auth mocking or token injection
was used anywhere in this pass.

| Surface | Desktop (1440×900) | Mobile (390×844) | Result |
| --- | --- | --- | --- |
| `/dashboard/interview` | ✅ | ✅ | 8 live Stack Overflow questions, vote/answer counts, accepted-answer marks, tag chips, attribution note. Switching JavaScript → Python changed both the header and the question set (separate cache entries). No horizontal overflow on mobile (scrollWidth 374 ≤ 390). |
| `/dashboard/readiness` | ✅ | ✅ | 2 real Arbeitnow roles for the Frontend track with company, location, remote badge, tags, "View role on Arbeitnow". Track chips and Refresh present. |
| `/projects/ai-ecommerce-platform` | ✅ | — | "Reference implementations" shows 3 live GitHub repositories (`vercel/next.js`, `DavidHDev/react-bits`, `payloadcms/payload`) with stars, language and licence; three-column grid. |
| `/dashboard/community` | ✅ | — | "Developer reading" shows 4 live dev.to articles with author, read time and reactions. |
| Error state (simulated) | ✅ | — | `window.fetch` patched in-page to reject `/integrations/` only: "Practice questions unavailable — Cannot reach the CodeVerse API". Restoring fetch and pressing **Try again** refetched 8 questions, so a failure neither sticks nor poisons the entry. |

**External links:** every outbound link on the four surfaces is `https`, has
`target="_blank"` and `rel="noreferrer noopener"`, and stays on the provider's
own host (`stackoverflow.com`, `github.com`, `dev.to`, `www.arbeitnow.com`).
Resolved with `curl -L`: GitHub 200, dev.to 200, Arbeitnow 200. Stack Overflow
returns **403 to curl** (bot protection on the question page, not a dead link);
the link itself comes from the Stack Exchange API's own `link` field.

**Console/network:** no application errors. The only console entries are the
dev-only React DevTools notice, the expected `NEXT_PUBLIC_API_URL` fallback
warning, and one `net::ERR_NETWORK_CHANGED` from the earlier computer
disconnect. Integration requests return 200 with `Cache-Control: no-store` on
the response.

## 5. Limitations and honest notes

* **Screenshots of the two below-the-fold sections were captured after
  success**, but the browser capture surface produced stale frames on pages
  under the app's smooth-scroll transform; those sections were verified by
  snapshot/DOM inspection and link collection as well. Screenshots are in
  `screenshots/`.
* **The `/api/auth/session` limiter (10 / 15 min / IP) was reached** during
  verification because each full page load re-establishes the session. That is
  the limiter working as designed, not a defect; I restarted my local dev API to
  clear its in-memory counter and continued. Client-side navigation avoids the
  extra calls.
* **`/projects/[projectId]/blueprint` shows "AI blueprint generation is
  unavailable"** because `GEMINI_API_KEY` is not set in this environment. That
  page is unrelated to this task and was not modified.
* The dev database falls back to local MongoDB
  (`mongodb://127.0.0.1:27017/codeverse`) because the Atlas cluster is not
  reachable from this machine; integration tests use
  `codeverse_integrations_test`.
* Nothing was committed or pushed; all changes are in the working tree.

## 6. Reproducing

```bash
cd server && npm test          # 73 passed, includes the 11 cache cases
cd server && npx tsc --noEmit && npm run build
cd client && npx tsc --noEmit && npm test && npm run lint && npm run build
```

To re-run the browser pass: start the API (`node dist/index.js`) and the web app
(`npx next dev -p 3000`), sign in with a real Firebase account, then visit
`/dashboard/interview`, `/dashboard/readiness`, any `/projects/<id>` page and
`/dashboard/community`. After a `next build`, delete `client/.next` before
starting `next dev` — a mixed build/dev cache breaks hydration and auth forms
appear inert.
