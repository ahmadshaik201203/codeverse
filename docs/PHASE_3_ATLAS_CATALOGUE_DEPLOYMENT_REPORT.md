# Phase 3 — Atlas Catalogue Deployment Report

**Date:** 25 November 2026
**Goal:** deploy the missing catalogue (domains, projects, skills, questions) to the Atlas `codeverse` database without disturbing Explore & Learn or any user data.
**Outcome:** **Domains (14) and projects (6) deployed and verified end-to-end. Skills and questions were deliberately NOT deployed** — they have no model, no API consumer, and point at a retired domain taxonomy. Details in §2.

---

## 1. Verdict

| Dataset | Source found? | Deployed | Reason |
| --- | --- | --- | --- |
| Domains | Yes — `server/src/scripts/seedDomains.ts`, 14 inline records | **Yes, 14** | Matches the local catalogue exactly |
| Projects | Yes — `server/src/scripts/seedProjects.ts`, 6 inline records | **Yes, 6** | Matches local; 2 reference domains that don't exist (§6) |
| Skills | **No usable source** — legacy collection only, no model/consumer | **No** | Would deploy orphaned data (§2.3) |
| Questions | **No usable source** — legacy collection only, no model/consumer | **No** | Same |

Explore & Learn is untouched: 8 categories, 158 resources, plus the test user's bookmark and completed resource — all confirmed after the deployment (§8).

---

## 2. Where each dataset comes from

### 2.1 Domains — 14 records, code-owned
`server/src/scripts/seedDomains.ts` contains a literal `seedData` array of 14 domains: 7 AI (`artificial-intelligence`, `machine-learning`, `deep-learning`, `generative-ai`, `llms`, `nlp`, `computer-vision`), 4 Data (`data-science`, `data-analytics`, `data-engineering`, `business-intelligence`) and 3 Development (`full-stack-development`, `mobile-app-development`, `desktop-development`).

The local database's 14 slugs match these exactly — the collection is fully reproducible from code.

### 2.2 Projects — 6 records, code-owned
`server/src/scripts/seedProjects.ts` contains a literal `projectSeedData` array of 6 projects (`ai-ecommerce-platform`, `rag-document-chat`, `scalable-microservices-gateway`, `collaborative-whiteboard`, `churn-analytics-dashboard`, `defensive-firewall`), each carrying `domainSlug`, skills, technologies, prerequisites and popularity. Local DB matches.

### 2.3 Skills (82) and questions (180) — legacy data with no source and no consumer

These two collections exist **only in the local database**, created `2026-11-06T11:17:42Z`. There is:

- **No model**: `server/src/models/` contains no `Skill` or `Question` model (models are User, Domain, Project, Blueprint, Enrollment, CommunityPost, XpEvent, LearningResource + its companions).
- **No code that reads them**: a search for `model<Skill`, `'Skill'`, `collection('skills')`, `'Question'`, `collection('questions')` across `server/src` returns **nothing**.
- **No controller or route** exposing them. Interview questions in the app come from the Stack Exchange integration (`integration.controller.ts`), not from this collection.
- **A retired taxonomy**: the skills reference 18 domain slugs — `ai-agents, ai-ml, blockchain, cloud-computing, computer-vision, cybersecurity, data-science, deep-learning, devops, full-stack-dev, gen-ai, llms, mobile-dev, nlp, reinforcement-learning, robotics, speech-ai, web-dev`. Only **5 of those 18** (computer-vision, data-science, deep-learning, llms, nlp) exist in the current 14-domain taxonomy. The old taxonomy is preserved in `server/backups/legacy-domains-2026-11-12.json`, which contains exactly those retired slugs (`ai-ml`, `category: "ai"`, …).

Deploying them would put 82 + 180 orphaned documents into Atlas that no endpoint can serve, with 13/18 domain references dangling. Per the instruction *"If any dataset is missing or relationships cannot be safely preserved, stop and report the blocker"*, **these two datasets were not seeded**. Inventing replacement entries was explicitly forbidden and was not done.

**Conclusion:** the "82 skills / 180 questions" in the Phase 2 audit were legacy records, not application catalogue. They should either be dropped from the local DB or re-modelled (a `Skill` schema and a `Question` schema with the current `domainSlug` values) in a later phase — that is a product decision, not a seeding task.

---

## 3. Script changes

Both seed scripts were upgraded; **no catalogue data was altered or added**.

`server/src/scripts/seedDomains.ts`
- validates required fields (`name, slug, description, category, difficulty`), enum values and duplicate slugs before connecting;
- prints the target database and whether the host is Atlas;
- prints collection counts before and after (`domains`, `projects`);
- supports `--dry-run`;
- upserts by `slug` (stable `_id`s, no duplicates).

`server/src/scripts/seedProjects.ts`
- same validation/counts/dry-run treatment;
- additionally resolves every `domainSlug` against the `domains` collection and **prints a warning listing unresolved references** instead of silently writing broken links.

`server/package.json` gained:
```json
"seed:domains": "ts-node src/scripts/seedDomains.ts",
"seed:projects": "ts-node src/scripts/seedProjects.ts",
```

Both scripts already contained the DNS override (`dns.setServers(['8.8.8.8','1.1.1.1'])`) and connect with `mongoose.connect(process.env.MONGODB_URI)` — **there is no local fallback in either script**; a failed connection exits non-zero.

`npx tsc --noEmit` → exit 0 after the edits.

---

## 4. Atlas connection evidence

Every command printed the resolved target before writing:

```
[Seed Domain] Connected: database "codeverse" (Atlas)
[Seed Project] Connected: database "codeverse" (Atlas)
```

and the direct connection check reported:

```
ATLAS BEFORE  db=codeverse atlas=true
```

The backend's `/api/health` at the same time: `{"status":"ok","database":"connected","databaseName":"codeverse"}`, with established sockets to Atlas shard IPs (`34.93.17.249`, `34.93.216.164`, `35.244.56.252` on 27017). No command ran with a `MONGODB_URI` override, and `.env` was not modified.

---

## 5. Commands executed (in order)

```bash
cd server

# read-only previews
npm run seed:domains  -- --dry-run
npm run seed:projects -- --dry-run

# deployment
npm run seed:domains
npm run seed:projects

# idempotency proof (second run)
npm run seed:domains
npm run seed:projects
```

Output:

```
[Seed Domain]  Before: domains=0, projects=0
[Seed Domain]  After:  domains=14, projects=0
[Seed Domain]  Done: +14 new, ~0 updated out of 14

[Seed Project] Connected: database "codeverse" (Atlas)
[Seed Project] Before: projects=0, domains=14
[Seed Project] WARNING: 2 seeded project(s) reference a missing domain:
  - scalable-microservices-gateway -> domainSlug "cloud-computing" does not exist
  - defensive-firewall -> domainSlug "cybersecurity" does not exist
[Seed Project] After: projects=6, domains=14
[Seed Project] Done: +6 new, ~0 updated out of 6
```

Second run (idempotency):

```
[Seed Domain]  Before: domains=14, projects=6 → After: domains=14, projects=6 → +0 new, ~14 updated
[Seed Project] Before: projects=6, domains=14  → After: projects=6, domains=14  → +0 new, ~6 updated
```

---

## 6. Before / after counts and relationship validation

| Collection | Before | After |
| --- | --- | --- |
| `domains` | **0** | **14** |
| `projects` | **0** | **6** |
| `skills` | 0 | 0 (not deployed — §2.3) |
| `questions` | 0 | 0 (not deployed — §2.3) |
| `learningresources` | 158 | **158** |
| `learningcategories` | 8 | **8** |
| `users` | 2 | **2** |
| `userbookmarks` | 1 | **1** |
| `userresourceprogresses` | 1 | **1** |
| `activities` | 3 | **3** |
| `enrollments`, `projectprogresses`, `roadmaps`, `roadmaptasks`, `xpevents`, `communityposts`, `blueprints` | 0 | **0** |

**Duplicates:** `distinct domain slugs = 14`, `distinct domain names = 14`, `distinct project slugs = 6`; aggregation for repeated slugs returned **0 duplicates** in both collections.

**Relationships:** 4 of 6 projects resolve to a seeded domain (`full-stack-development` ×2, `generative-ai`, `data-science`). 2 remain unresolved:

| Project | `domainSlug` | Exists? |
| --- | --- | --- |
| `scalable-microservices-gateway` | `cloud-computing` | **No** |
| `defensive-firewall` | `cybersecurity` | **No** |

These were written as-is because the source data is authoritative and creating two new domains would have meant inventing catalogue entries. Consequence: both projects appear in the full project library and at their own URLs, but not under any domain page. This is a pre-existing data defect inherited from the seed file, now visible instead of hidden.

---

## 7. API verification (Atlas, real Firebase ID token)

| Check | Result |
| --- | --- |
| `GET /api/health` | 200 — `databaseName: "codeverse"` |
| `GET /api/domains` | 200 — **count 14** |
| `GET /api/projects` | 200 — **count 6**, all six slugs returned |
| `GET /api/domains/full-stack-development` | 200 — "Full Stack Development", 4 skills (`Frontend UI, Backend APIs, Database Design, Auth`), 5 technologies |
| `GET /api/domains/full-stack-development/projects` | 200 — **count 2** (`ai-ecommerce-platform`, `collaborative-whiteboard`) |
| `GET /api/domains/generative-ai/projects` | 200 — **count 1** |
| `GET /api/domains/cloud-computing` | **404** — expected; the orphan domain genuinely does not exist |
| `GET /api/projects/ai-ecommerce-platform` | 200 — "AI-Powered E-Commerce Platform", 4 skills, `domainSlug: full-stack-development` |
| `GET /api/resources/categories` | 200 — 8 categories summing to **158** |
| `GET /api/resources/python-tutorial` | 200 — `bookmarked: true`, `progress.status: completed` |
| `GET /api/resources/bookmarks` | 200 — `count: 1` |

---

## 8. Browser verification

Real Firebase session (`learn.browse.2026@codeverse.test`), backend on Atlas.

| Page | Viewport | Result |
| --- | --- | --- |
| `/dashboard/domains` | **390×844** | 14 domains with difficulty badges, descriptions and technologies; cards link to `/domains/<slug>`; **no horizontal overflow** (`scrollWidth 374` vs 390) |
| `/dashboard/projects` | **390×844** | All **6** projects rendered with hours, featured and difficulty; links to `/projects/<slug>`; **no overflow** |
| `/domains/full-stack-development` | 1440×900 | "Full Stack Development", required skills (4), technologies (5), target roles (2), links to the domain project list |
| `/projects/ai-ecommerce-platform` | 1440×900 | Full detail: title, 24 hours, SaaS badge, description, problem statement, and the Blueprint / Roadmap / Workspace actions |

**Console/network on the two detail pages:** every request was 200 — document, scripts, CSS, font, `POST /api/auth/session`, `GET /api/domains/…`, `GET /api/projects/…`, `GET /api/resources/recommended…`, `GET /api/integrations/github/repos…`. The device log did contain two `403` and two `404` entries from **earlier pages in the same session** (the admin 403 check and the unknown-resource 404 check from the audit); they do not appear in this page's request list. No JavaScript exceptions were logged.

**Not tested:** blueprint generation from a seeded project (`POST /api/ai/project-blueprint`) and roadmap generation. Both buttons are present on the project page, but generating them would write Blueprint/roadmap documents and consume Gemini quota; no claim is made about them here.

---

## 9. Preservation checks

- **Explore & Learn untouched:** 8 categories / 158 resources before and after; `/resources/python-tutorial` still `bookmarked: true` and `completed`; `/resources/bookmarks` still `count: 1`.
- **Users untouched:** 2 users, same emails, unchanged — seeding only wrote `domains` and `projects`.
- **No deletes, drops or resets** were executed. No `deleteMany`, `dropDatabase` or `drop()` call exists in either seed script; both only `updateOne(..., {upsert: true})`.
- **User-generated records untouched:** `enrollments`, `projectprogresses`, `roadmaps`, `roadmaptasks`, `xpevents` all still 0 (they were empty before).
- No `.env` change, no credential printed.

---

## 10. Remaining blockers

| # | Item | Severity |
| --- | --- | --- |
| 1 | **Skills and questions are not deployable.** No model, no API, and their domain references belong to the retired taxonomy (`ai-ml`, `robotics`, `web-dev`, …). Expected 82/180 counts therefore cannot be met without re-modelling. | Blocker for that part of the target |
| 2 | **Two projects reference non-existent domains** (`cloud-computing`, `cybersecurity`), so they are unreachable from any domain page. | Medium |
| 3 | Blueprint and roadmap generation were not exercised end-to-end after seeding. | Unverified |

Recommended follow-ups (not done, out of scope): define `Skill` and `Question` schemas against the current domain slugs and re-create their content deliberately; either add `cloud-computing`/`cybersecurity` as real domains or re-point those two projects.

---

## 11. Compliance

Audit-only rules respected: no UI redesign, no authentication change, no unrelated features, no `.env` edits, no secrets printed, no deletions, nothing committed or pushed. The only code changes are the two seed scripts plus two npm script entries, as required by the task.

---

## 12. Bottom line

Atlas now serves **14 domains and 6 projects** from real data, verified through the API and in the browser at desktop and mobile widths, with Explore & Learn and all user records untouched. The 82 skills and 180 questions could not be deployed because they are **orphaned legacy documents with no schema or consumer** — deploying them would have meant shipping data the application cannot use, so they were left out and reported rather than fabricated.
