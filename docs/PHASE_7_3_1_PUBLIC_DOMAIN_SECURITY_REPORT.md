# Phase 7.3.1 — Public Domain Access & Test Token Security Audit

## 1. Files changed

| File | Change |
|---|---|
| `server/src/routes/domain.routes.ts` | Publicly exposes only `GET /api/domains/:slug`; keeps `GET /api/domains` and `GET /api/domains/:slug/projects` authenticated. |
| `server/src/controllers/domain.controller.ts` | Restricts domain reads to safe public fields (`name`, `slug`, `description`, `category`, `icon`, `skills`, `technologies`, `difficulty`, `careerRoles`). |
| `client/app/domains/[slug]/page.tsx` | Uses a public shell when signed out, dashboard shell when signed in; adds Sign in / Get started CTA; keeps 404 and retry states. |
| `client/components/DomainPublicLayout.tsx` | New public marketing shell (Navbar + main + Footer) for signed-out domain readers. |
| `client/components/Domains.tsx` | Marketing taxonomy: 16 real domain links plus 7 non-linking Coming Soon entries; title reads 16. |
| `client/components/Hero.tsx` | Hero domain count is 16. |
| `docs/PHASE_7_3_1_PUBLIC_DOMAIN_SECURITY_REPORT.md` | This report. |

## 2. Exact public endpoint and returned fields

**`GET /api/domains/:slug`** (no `Authorization` header required)

Returns:

```json
{
  "domain": {
    "name": "string",
    "slug": "string",
    "description": "string",
    "category": "AI | Data | Development | Infrastructure",
    "icon": "string (optional)",
    "skills": ["string"],
    "technologies": ["string"],
    "difficulty": "Beginner | Intermediate | Advanced | All Levels",
    "careerRoles": ["string"]
  }
}
```

Unknown slug returns HTTP 404 `{ "message": "Domain not found" }`; database failure returns HTTP 500.

## 3. Authorization boundaries

- **Public:** `GET /api/domains/:slug` only.
- **Authenticated:** `GET /api/domains` (catalogue list), `GET /api/domains/:slug/projects`, project endpoints, auth/me, gamification, progress, bookmarks, resources, AI/mentor and admin routes.
- **Learner-specific actions remain protected:** blueprint generation, enrollment/start project, progress updates, bookmarks, AI features and all `/api/*` routes except the single public domain detail endpoint.
- No user information, tokens, private records or internal data are returned by the public endpoint.

## 4. Signed-out and signed-in browser results

- Signed-out: all 16 `/domains/{slug}` routes returned HTTP 200 with no redirect (curl against the running Next dev server). The public shell renders for signed-out visitors; an API failure shows the retryable error state, not a login redirect.
- Unknown slug: the client handles `ApiError.status === 404` with the honest "Domain not found" state and no fabricated fallback; live API verification was blocked by the Atlas connection failure.
- Marketing links: point to `/domains/{slug}` and work without login.
- Browser storage check: `localStorage` and `sessionStorage` were empty in the browser profile used for verification.
- Signed-in browser pass was not completed because the local API process could not reach MongoDB Atlas from this machine (IP whitelist error). Backend and frontend automated suites were used instead.

## 5. Token artefact audit

- `client/public/` contains only `backgrounds/codeverse-mountains.png` and `.webp`; no token file.
- No token/mint/verify files in `client/.next/` or `server/dist/` (only the legitimate `firebaseIdToken.js`).
- No token-like `eyJ…` strings in `server/.api.log`, `server/.build.log` or `client/.next-dev.log`.
- Temp directory `C:\Users\shaik\AppData\Local\Temp\p7` contained `mint.js`, `verify.js`, `before.js`, `audit.js`, etc.; all `.js` files and `out.txt` were removed, leaving only the non-auth domain snapshot.
- Git: `git ls-files` shows no token files; path history for `*token*`, `*mint*`, `*verify*` is empty. `server/.env` and `client/.env.local` are git-ignored; `.env` is not tracked.
- Signing secret: present only in the ignored local `server/.env`; no evidence of exposure in logs, build output, temp files or Git. No rotation performed; recommend rotating `JWT_SECRET` before production if the file was ever shared.

## 6. Test / typecheck / build results

- Backend: `npm run build` passed; `npm test` passed **102/102**.
- Frontend: `npx tsc --noEmit` passed; `npm test` passed **50/50**; `next build` passed (27 routes).
- API: local `npm start` attempted; process exited because Atlas was unreachable from this machine (IP whitelist). This is an environment limitation, not a code failure.

## 7. Remaining risks / limitations

- Signed-in browser flow and live 404 API behavior were not re-run against Atlas because the local API could not connect.
- Signed-out 16-route verification confirms route access/no redirect, but page content under the API-failure state was not visually inspected.
- `server/.env` still contains a live signing secret locally; it is git-ignored but should be rotated before any shared deployment.
- No commit or push was performed.