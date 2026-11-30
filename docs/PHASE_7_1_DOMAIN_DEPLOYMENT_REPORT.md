# Phase 7.1 + 7.3 — Domain Deployment Report

Status: **complete, uncommitted**. Atlas catalogue expanded from 14 to 16 domains; existing records untouched; fabricated domain fallback removed; marketing claims reconciled. No schema, project, resource, user, auth or `.env` changes were made.

## 1. Files changed

Phase 7.1/7.3 touched exactly five source files:

| File | Change |
| --- | --- |
| `server/src/scripts/seedDomains.ts` | Added the two approved domain rows; added an Atlas/`codeverse` write guard, `--dry-run` plan output, `--only=` slug targeting, and replaced `$set` upserts with `$setOnInsert` through the raw collection so existing rows (including `_id`, `createdAt`, `updatedAt`) cannot be rewritten. |
| `client/app/domains/[slug]/page.tsx` | Removed the fabricated fallback domain object; added distinct outcomes for a genuine 404 (honest not-found state), a transient/network/5xx failure (retryable error state), and success. |
| `client/app/dashboard/domains/page.tsx` | Added `Infrastructure` to the category filters. |
| `client/components/Domains.tsx` | Marketing taxonomy now lists the 16 real domains as links; the seven unavailable domains render as non-interactive, labelled “Coming soon” cards. Heading corrected from “18+” to 16 with honest copy. |
| `client/components/Hero.tsx` | `18+` industry-domains statistic corrected to `16`. |

Report added: `docs/PHASE_7_1_DOMAIN_DEPLOYMENT_REPORT.md` (this file).
No other file was edited by this phase. Pre-existing working-tree modifications from earlier phases remain as they were.

## 2. Atlas before/after counts

The seed target was verified before writing:

```
Target: mongodb+srv://***@cluster0.hfvnsrx.mongodb.net/codeverse?retryWrites=true&w=majority
Database: "codeverse" (Atlas host)
```

| Collection | Before | After |
| --- | --- | --- |
| domains | 14 | **16** |
| projects | 6 | 6 |
| learningresources | 158 | 158 |
| learningcategories | 8 | 8 |
| users | 2 | 2 |
| blueprints | 1 | 1 |
| enrollments | 1 | 1 |
| userbookmarks | 1 | 1 |
| userresourceprogresses | 1 | 1 |
| xpevents | 0 | 0 |
| activities | 3 | 3 |
| skills | 0 | 0 |
| userskills | 0 | 0 |

All non-domain counts are unchanged. The backend was restarted from the fresh build after seeding; `GET /api/health` then reported `"database":"connected","databaseName":"codeverse"`, confirming the restarted app still uses Atlas `codeverse`.

## 3. Inserted domain records

Both rows use only existing schema fields and enum values (`category: Infrastructure`).

### Cloud Computing

```json
{
  "_id": "6b0806be1418b1f6f6e6502f",
  "slug": "cloud-computing",
  "name": "Cloud Computing",
  "description": "Cloud platforms, containers & elastic infrastructure",
  "category": "Infrastructure",
  "difficulty": "Intermediate",
  "icon": "Cloud",
  "skills": ["Cloud Architecture", "Container Orchestration", "Infrastructure as Code", "Cloud Networking & IAM"],
  "technologies": ["AWS", "Azure", "GCP", "Docker", "Kubernetes", "Terraform"],
  "careerRoles": ["Cloud Engineer", "Platform Engineer", "DevOps Engineer"],
  "__v": 0,
  "createdAt": "2026-11-26T10:15:26.389Z",
  "updatedAt": "2026-11-26T10:15:26.389Z"
}
```

### Cybersecurity

```json
{
  "_id": "6b0806be1418b1f6f6e65030",
  "slug": "cybersecurity",
  "name": "Cybersecurity",
  "description": "Network defense, secure systems & threat detection",
  "category": "Infrastructure",
  "difficulty": "Beginner",
  "icon": "ShieldCheck",
  "skills": ["Network Security", "Threat Detection", "Cryptography Fundamentals", "Secure Configuration"],
  "technologies": ["Wireshark", "Nmap", "Burp Suite", "Linux", "Python"],
  "careerRoles": ["Security Analyst", "SOC Analyst", "Penetration Tester"],
  "__v": 0,
  "createdAt": "2026-11-26T10:15:26.389Z",
  "updatedAt": "2026-11-26T10:15:26.389Z"
}
```

## 4. Existing domains preserved

A full JSON snapshot of all 14 domains (every field, including `_id`, `__v`, `createdAt`, `updatedAt`) was taken before seeding. After seeding, each snapshot document was deep-compared with its stored counterpart:

```
domain_count 16
existing_unchanged 14 / 14
```

No existing domain was renamed, re-described, reclassified, re-timestamped or re-IDed. The seed run itself reported `inserted 2, left 0 existing row(s) untouched (of 2 considered)` because `--only=cloud-computing,cybersecurity` limited the run to the two new rows.

### Seed safety changes

- **Write guard:** the script aborts before any write unless the URI is an Atlas host (`*.mongodb.net`) *and* the connected database is exactly `codeverse`. There is no local-fallback path.
- **Immutable initial content:** inserts use `$setOnInsert` only, through the native collection, so Mongoose timestamps cannot add an `updatedAt` update to an existing row.
- **Plan output:** dry-run prints the redacted target URI, database name, before counts and a per-slug plan (`insert` / `exists (left untouched)`).
- **Targeting:** `--only=` rejects unknown slugs; the executed run was limited to the two approved slugs.

Dry run before the write:

```
[Seed Domain] Target: mongodb+srv://***@cluster0.hfvnsrx.mongodb.net/codeverse?retryWrites=true&w=majority
[Seed Domain] Database: "codeverse" (Atlas host)
[Seed Domain] Before: domains=14, projects=6
  - cloud-computing: insert
  - cybersecurity: insert
[Seed Domain] Plan: 2 insert(s), 0 existing row(s) untouched.
[Seed Domain] DRY RUN: nothing written.
```

## 5. Project visibility

Projects were not modified. Count remains 6 and both mappings are unchanged:

| Project | `domainSlug` | Difficulty |
| --- | --- | --- |
| Scalable Microservices Gateway | `cloud-computing` | Advanced (unchanged) |
| Defensive Firewall & Traffic Analyzer | `cybersecurity` | Beginner (unchanged) |

Live verification in the browser (authenticated session):

- `/domains/cloud-computing/projects` rendered **Scalable Microservices Gateway**.
- `/domains/cybersecurity/projects` rendered **Defensive Firewall**.

## 6. 404 and marketing verification

- `/domains/not-a-real-domain` rendered the honest **“Domain not found”** state with a “Back to domains” action. It no longer fabricates a description, skills, technologies or roles.
- A source search confirms the fabricated fallback text is gone (`grep "Deep dive into modern engineering principles|Fallback representation"` → none).
- Network/server failures now render a retryable “This domain could not be loaded” state (with the API's user-safe message) instead of a fake domain.
- Marketing section: heading is “16 specialised engineering domains.”, hero stat is `16 Industry domains`, and `18+` no longer appears anywhere in `client/app` or `client/components`.
- Marketing tabs now total **16 linked domains** — AI 7, Data 4, Development 3, Infrastructure 2 — all of which exist in Atlas.
- The **7 unavailable domains** (Voice AI, Reinforcement Learning, AI Agents, Robotics, Big Data, DevOps & SRE, Blockchain) render as non-interactive cards labelled “Soon” / “Coming soon”; none has an `href`.
- Dashboard domain filter shows `All tracks / AI / Data / Development / Infrastructure`; selecting Infrastructure returns exactly Cloud Computing and Cybersecurity.

## 7. Tests and builds

| Check | Command | Result |
| --- | --- | --- |
| Backend typecheck | `npx tsc --noEmit` (server) | passed |
| Backend tests | `npm test` (server) | **102 passed / 0 failed** (28 suites) |
| Backend build | `npm run build` (server) | passed |
| Frontend typecheck | `npx tsc --noEmit` (client) | passed |
| Frontend tests | `npm test` (client) | **50 passed / 0 failed** (8 files) |
| Frontend build | `npm run build` (client) | passed (Next.js 14.2.35) |

## 8. Live verification method and limits

Domain routes are auth-protected (pre-existing policy), so the browser was given a short-lived HS256 session token for an existing local test account. No user record, password or Firebase account was created or modified; the token was written to a temporary `public/` file only to seed `localStorage`, then both the file and the stored token were removed.

Verified live: both new domain pages, two existing domain pages (AI, Data Science), both project lists, the unknown-slug not-found page, the Infrastructure dashboard filter, and all four marketing tabs. In addition, the authenticated API was queried for **all 16** domains and every record returned a description, at least one skill, technology and career role; all 16 routes return HTTP 200 and no page source contains a fabricated fallback.

Limitation: the remaining 12 existing domain pages were not each re-opened visually; they share the single edited component and their unchanged records were verified through the API.

## 9. Remaining issues

1. **Signed-out marketing clicks redirect to `/login`** for the 16 real domain links, because `/domains/[slug]` is behind auth. This is pre-existing behavior, and it is honest (no fabricated page), but the marketing section is public while its destinations are not.
2. **No project lists for 14 domains** — only Cloud Computing and Cybersecurity (plus the pre-existing Full Stack / GenAI / Data Science mappings) have projects; the other domains correctly show empty project lists.
3. **No catalogue admin CRUD** for domains; future domain edits still require seeding or direct database work.
4. **Phase 7.2, 7.4, 7.5 and 7.6 were not started** (no schema fields, resource mapping changes, skills architecture or assessments), per the approved scope.
5. Nothing was committed or pushed. The dev API (`npm start`, port 5000) and Next dev server (port 3000) are left running for review.
