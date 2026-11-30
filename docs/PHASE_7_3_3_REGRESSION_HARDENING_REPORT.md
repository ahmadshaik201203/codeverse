# Phase 7.3.3 — Final Regression Hardening Report

**Date:** 2026-11-28
**Scope:** Diagnose the shared-browser hydration/redirect anomaly and add automated coverage for the domain route authorization boundary.
**Result:** Root cause **found and fixed** with reproducible evidence; 8 focused backend tests added (backend suite now **110/110**). No authentication, JWT, `.env`, data or Firebase changes.

---

## 1. Root cause (established, not assumed)

**The dev server was serving JavaScript chunks with `Cache-Control: public, max-age=31536000, immutable` on content-unhashed URLs.** Any browser that had loaded a page before a code change kept executing the *old* bundle forever, while the server kept sending *new* server-rendered HTML. That is a guaranteed hydration mismatch, and the stale bundle also ran superseded page code.

### 1.1 Evidence chain

**(a) The response header was wrong for development**

```
$ curl -I http://127.0.0.1:3000/_next/static/chunks/app/domains/%5Bslug%5D/page.js
Cache-Control: public, max-age=31536000, immutable
Last-Modified: Sat, 28 Nov 2026 14:52:11 GMT
```

The URL contains no content hash, but the header promised the file would never change for a year. In production the same rule is safe because Next.js emits hashed filenames (`page-5de779345e99f584.js`).

**(b) The browser was genuinely running an older bundle than the server**

From the affected tab, comparing the cached copy (`cache: 'force-cache'`) with the server's current copy:

| Chunk | Cached in browser | Served by dev server | Contains current code? |
|---|---|---|---|
| `app/login/page.js` | 2,598,930 B | 2,608,765 B | cached: **no** `onForgotPassword`, no "Forgot password?" |
| `app/domains/[slug]/page.js` | 2,825,142 B | 2,938,600 B | cached: **no** `DomainPublicLayout` |

`performance.getEntriesByType('resource')` reported `transferSize: 0` for those chunks — served from the HTTP cache, no network.

**(c) That explains the exact hydration error text**

Diffing the server HTML against the hydrated DOM on `/login`:

- server: `…Sign In` **`Forgot password?`** `Or sign in with…`
- client: `…Sign InOr sign in with…`

The client bundle predates the password-reset button, so React found a text node the client component tree never produced. The reported overlay message was exactly *"Text content does not match server-rendered HTML"*.

**(d) That explains the redirect to `/login`**

The cached `app/domains/[slug]/page.js` has **no** `DomainPublicLayout` reference — it is the pre-Phase-7.3.1 page, which wrapped the detail view in the protected shell. After the hydration failure React discarded the server tree and re-rendered from that stale module, so the old auth guard mounted with `user === null` and executed `router.push('/login')`. A `pushState` capture taken at that moment showed the push originating from a React commit effect, with the app tree already unmounted — consistent with re-rendering superseded code, not with the current source.

**(e) Why only the shared profile showed it**

A cold profile (incognito) has an empty HTTP cache, so it fetched the current chunks: `/login` rendered "Forgot password?" with no overlay. The production build was unaffected because its chunk URLs are content-hashed. Nothing in the authentication logic, `AuthContext`, `ProtectedRoute` or the domain page was at fault: no browser-only value is read during render — `localStorage`, `matchMedia`, `window` and `document` reads all sit inside `useEffect` blocks (`SmoothScroll`, `Reveal`, `TaglineReveal`, `Navbar`, `AuthContext`).

### 1.2 Contributing factor observed

The affected tab also logged `[Fast Refresh] rebuilding` while the document was still hydrating. Fast Refresh pushes the newest module graph to a page whose HTML was rendered earlier; with correct cache headers that resolves cleanly, but paired with an immutable stale chunk it produced repeated hydration failures (5 logged in one page load).

---

## 2. Fix

`client/next.config.mjs` — the immutable header is now applied only to production output:

```js
async headers() {
  const cache = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];
  return [
    { source: '/:path*', headers: securityHeaders },
    // Production output is content-hashed, so an immutable header can never
    // pin the wrong file. Development chunks are rebuilt on every edit but
    // keep stable, unhashed URLs: an immutable header there makes the browser
    // reuse an outdated bundle indefinitely, which breaks hydration (and can
    // run superseded page code) after any change.
    ...(isDev ? [] : [{ source: '/_next/static/:path*', headers: cache }]),
    { source: '/backgrounds/:path*', headers: cache },
  ];
}
```

Security headers (`X-Frame-Options`, CSP report-only, etc.) are untouched and still applied to every path; the static background asset keeps its long cache in both modes.

### Verification of the fix

| Environment | Before | After |
|---|---|---|
| `next dev` chunk | `public, max-age=31536000, immutable` | `no-store, must-revalidate` |
| `next dev` background | `immutable` | `immutable` (unchanged, safe) |
| `next start` (production) chunk `page-5de779345e99f584.js` | `immutable` | `immutable` (unchanged, hashed filename) |
| Security headers on `/login` | present | present |

Recovery of the previously broken profile, after the poisoned entries were re-fetched once with a bypassing request:

- `/login` → "Forgot password?" rendered, **no** overlay, **no** hydration error.
- `/domains/cybersecurity` → stayed on the URL (no redirect), `h1 "Cybersecurity"`, sections *Required skills / Technologies / Target roles / Ready to build?*, signed-out CTA present, no overlay.

**Note for other clients:** browsers that cached a chunk before this fix hold an `immutable` entry and will keep using it until one hard reload (Ctrl/Cmd+Shift+R). New loads and new visitors are unaffected from now on.

---

## 3. Automated domain route tests

New file: `server/src/__tests__/domains.api.test.ts` (8 tests), following the existing convention — real Express app on an ephemeral port, isolated database `codeverse_domains_test` guarded by the `_test` suffix rule, dropped between tests. Atlas/`codeverse` is never touched.

| # | Test | Asserts |
|---|---|---|
| 1 | `GET /api/domains/:slug` is readable without authentication | 200, payload wrapped in `domain` |
| 2 | Returns exactly the approved public fields | sorted keys deep-equal the nine-field allowlist, values correct |
| 3 | Never exposes ids, schema internals or timestamps | `_id`, `__v`, `createdAt`, `updatedAt`, `owner`, `createdBy` absent from the object *and* from the serialized body; no 24-hex id serialized |
| 4 | Normalizes slug casing | `CYBERSECURITY` resolves to `cybersecurity` |
| 5 | Unknown slug → real 404 | 404, no `domain` body, "Domain not found" |
| 6 | Catalogue stays behind authentication | `GET /api/domains` → 401 `UNAUTHORIZED`, no `domains` body |
| 7 | Domain project listing stays behind authentication | `GET /api/domains/:slug/projects` → 401, no `projects` body |
| 8 | Learner-only siblings stay closed | `POST /api/ai/project-blueprint`, `GET /api/progress/me`, `GET /api/resources/bookmarks` → 401 |

Why these assertions matter: before this file, a search of `server/src/__tests__` for the domain routes returned nothing, so regressing `/api/domains` back to fully public (or exposing `_id`) would not have failed CI.

---

## 4. Browser verification after the fix

| Check | Result |
|---|---|
| Signed-out `/domains/cybersecurity` in the previously broken shared profile | 200, no redirect, `h1 "Cybersecurity"`, public CTA, no overlay |
| Signed-out `/login` in the same profile | "Forgot password?" present, no overlay, no hydration error |
| Signed-out clean profile (incognito) | Same result, no overlay |
| Signed-in (real Firebase sign-in by the owner) | `/dashboard` → `h1 "Welcome back, ahmadshaik201203"`, 18 sidebar links, no overlay |
| Signed-in domain page | `h1 "Cybersecurity"` inside dashboard chrome, public CTA absent |
| Signed-in navigation | Navigating from the domain page reached `/projects/collaborative-whiteboard` (protected route) with the dashboard sidebar (21 dashboard links) and no overlay |
| 16 public pages server-side | Still 200 with public shell (unchanged from 7.3.2) |

No authentication was weakened: `ProtectedRoute` was not modified, no redirect was added, and the public domain page still renders only when `useAuth().user` is null while signed-in users keep `DashboardLayout`.

---

## 5. Build and test results

| Check | Result |
|---|---|
| `cd server && npm test` | exit 0 — **110 tests, 110 pass, 0 fail** (102 existing + 8 new) |
| `cd server && npm run build` | exit 0 |
| `cd client && npx tsc --noEmit` | exit 0 |
| `cd client && npm test` | exit 0 — **50 tests, 50 pass** (8 files) |
| `cd client && npm run build` | exit 0 — compiled successfully, 27/27 static pages, `ƒ /domains/[slug]` present |

---

## 6. Files changed

| File | Change |
|---|---|
| `client/next.config.mjs` | Immutable cache header for `/_next/static/*` now applies only outside development. |
| `server/src/__tests__/domains.api.test.ts` | New: 8 tests for the public/protected domain boundary. |
| `docs/PHASE_7_3_3_REGRESSION_HARDENING_REPORT.md` | This report. |

No changes to Firebase auth, JWT, `.env`, domain/project/resource/user records, or Atlas.

---

## 7. Unresolved limitations

1. **Existing poisoned caches need one hard reload.** The fix stops new stale entries; a browser that already stored an `immutable` chunk will not revalidate it on its own.
2. **No automated assertion for the header rule.** The dev `no-store` behaviour is verified manually (curl) in this phase; a config-level test would be the durable guard.
3. **Only the two previously failing routes were re-checked in the shared profile.** Reproducing the exact pre-fix state again would require a fresh browser profile, a page load, then a source edit; the byte-level evidence above establishes causality without that replay.
4. **The dev-only `immutable` header was also present in earlier phases**, so any earlier browser-based observation made from a long-lived profile (including Phase 7.3.2's hydration anomaly) should be read with that in mind.
5. Phase 7.4 was not started; nothing was committed or pushed.
