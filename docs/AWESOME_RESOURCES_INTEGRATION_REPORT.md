# Awesome Resources Integration Report

**Feature:** Explore & Learn — curated learning-resource catalogue
**Date:** 25 November 2026
**Scope:** Research `sindresorhus/awesome` and the curated lists it links to, then integrate a validated, categorised catalogue of learning resources into CodeVerse with search, filters, bookmarks, progress tracking, detail pages, admin management and contextual recommendations.

The source lists were **not copied**. They were researched, categorised and distilled into CodeVerse's own metadata, and every entry links out to the original resource.

---

## 1. Research method

The upstream repositories were cloned to a temporary directory **outside** this project (`/tmp/awesome-research`, `/tmp/awesome-src`) and read there. Nothing from those clones is part of the CodeVerse repository.

Repositories inspected:

| Repository | Used for |
| --- | --- |
| `sindresorhus/awesome` | Top-level index: the category structure and the links to each topic list. License: **CC0 1.0 Universal**. |
| `prakhar1989/awesome-courses` | University and MOOC courses. |
| `liuchong/awesome-roadmaps` | Developer roadmaps. |
| `josephmisiti/awesome-machine-learning` | ML libraries, courses and references. |
| `ChristosChristofidis/awesome-deep-learning` | Deep-learning courses and tutorials. |
| `steven2358/awesome-generative-ai` | Generative-AI courses, agents and reference material. |
| `tayllan/awesome-algorithms` | Algorithms and data-structures material. |
| `lnishan/awesome-competitive-programming` | Competitive-programming practice sites and archives. |

What was read in each: the README structure and category headings, the entries themselves, the contribution guidelines, and the license file.

**Licensing position.** `sindresorhus/awesome` is published under CC0, which is why its structure can be adapted freely. The linked lists each state their own license in their repository; CodeVerse only uses them to *discover* resources. No list text, descriptions or section copy is reproduced — every catalogue entry has CodeVerse-authored metadata (`description`, `tags`, `difficulty`, `pricing`, `format`) and an outbound `url`, and the originating list is recorded in `source` / `sourceUrl` so the resource page can credit it.

Selection rules applied:

- Prefer the **official** source of a resource (Python docs over a mirror, MIT OCW over a re-upload).
- Reject entries that are dead, paywalled-without-a-verifiable-free-tier, or unrelated to a learning path CodeVerse supports.
- Deduplicate by URL and by slug; one canonical entry per resource.
- Pricing (`free`, `free-audit`, `paid`) is only recorded where it is verifiable from the provider's own site — no guesses.

---

## 2. Catalogue

158 resources across 8 categories, all seeded as `LearningResource` documents:

| Category slug | Label | Count |
| --- | --- | --- |
| `roadmaps` | Roadmaps | 25 |
| `languages` | Programming languages | 30 |
| `ai-ml` | AI & machine learning | 25 |
| `university-courses` | University courses | 23 |
| `learning-resources` | Learning resources | 20 |
| `books-documentation` | Books & documentation | 14 |
| `interview-prep` | Interview preparation | 11 |
| `project-ideas` | Project ideas | 10 |
| | **Total** | **158** |

Attribution spread by originating list:

| Origin | Entries |
| --- | --- |
| `sindresorhus/awesome` | 94 |
| `prakhar1989/awesome-courses` | 23 |
| `liuchong/awesome-roadmaps` | 11 |
| `steven2358/awesome-generative-ai` | 11 |
| `josephmisiti/awesome-machine-learning` | 9 |
| `ChristosChristofidis/awesome-deep-learning` | 5 |
| `tayllan/awesome-algorithms` | 3 |
| `lnishan/awesome-competitive-programming` | 2 |

Each entry stores: `title`, `slug`, `description`, `category`, `subcategory`, `provider`, `url`, `difficulty`, `pricing`, `format`, `tags`, `source`, `sourceUrl`, `attribution`, `licenseNote`, `featured`, `order`, `active`, and `validation { status, httpStatus, checkedAt }`.

The catalogue lives as typed seed data in `server/src/data/learningResourcesPartA.ts` and `PartB.ts`, combined in `learningResources.ts`. It is a document catalogue, not a single mega-document: each resource is its own MongoDB document, and the 8 categories are seeded as separate `LearningCategory` documents so counts, labels and ordering are admin-manageable.

---

## 3. URL validation

`npm run validate:resources` performs a real HTTP GET for every catalogue URL — browser user agent, redirects followed, 20 s timeout, 8 concurrent workers — and writes the outcome to the database.

Latest full run (against the running local database):

```
[Validate] Checking 158 catalogue URLs …
[Validate] reachable 152 · blocked 6 · unreachable 0
  blocked 403 real-python → https://realpython.com/
  blocked 403 opencv-python-tutorials → https://docs.opencv.org/4.x/d6/d00/tutorial_py_root.html
  blocked 403 codeforces → https://codeforces.com/
  blocked 403 linux-journey → https://linuxjourney.com/
  blocked 403 designing-data-intensive-applications → https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/
  blocked 403 leetcode-75 → https://leetcode.com/studyplan/leetcode-75/
```

| Outcome | Count | Meaning |
| --- | --- | --- |
| Reachable (2xx/3xx) | 152 | Verified live. |
| Blocked (401/403/429) | 6 | Real resources that refuse automated clients. Recorded as `blocked` — **never** as reachable. |
| Unreachable | 0 | None in the current catalogue. |

**Rejections during curation.** Three initial URLs failed validation and were replaced rather than shipped broken:

| Rejected URL | Problem | Replacement |
| --- | --- | --- |
| `roadmap.sh/database` | Did not resolve to a live roadmap | `roadmap.sh/sql`, retitled "SQL Roadmap" |
| `roadmap.sh/deep-learning` | Page not found | `github.com/mrdbourke/machine-learning-roadmap`, retitled to match the new source |
| `roadmap.sh/project-ideas` | Page not found | `roadmap.sh/projects` |

Entries whose only hosted form was a paywalled copy, or whose topic did not map to a supported learning path, were dropped before the catalogue was assembled; the counts above are what survived. The seed script additionally enforces unique slugs and unique URLs and refuses malformed or non-HTTP URLs before touching the database.

---

## 4. Data model

`server/src/models/LearningResource.ts`

- **`LearningResource`** — catalogue entry as described above, with enum-validated `category`, `difficulty`, `pricing`, `format`. Indexes on `slug` (unique), `category + active`, `active + order`, and text search support for `title` / `description` / `tags` / `provider`. `validation` is a subdocument owned by the validator, not the seed.
- **`LearningCategory`** — `slug`, `label`, `description`, `icon`, `order`, `active`. Drives the category chips and their counts.
- **`UserBookmark`** — `user` + `resource`, unique compound index. One row per user per resource.
- **`UserResourceProgress`** — `user` + `resource`, unique compound index, `status` (`in-progress` / `completed`), `completedAt`. Progress is never seeded and never shared; it only ever exists because a learner created it.

Removal is a soft delete (`active: false`) so existing bookmarks and progress keep resolving to a real resource.

---

## 5. API

Mounted at `/api/resources` (`server/src/routes/resources.routes.ts`), controller in `server/src/controllers/resources.controller.ts`. Every route requires authentication; the user identity always comes from the verified token, never from a request field.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/categories` | Categories with live per-category counts. |
| GET | `/` | Paginated catalogue: `q`, `category`, `difficulty`, `pricing`, `format`, `subcategory`, `tag`, `tags`, `page`, `limit`, `sort`. |
| GET | `/recommended` | Contextual recommendations: `domain`, `q`, `category`, with a domain→tag fallback. |
| GET | `/bookmarks` | The caller's saved resources plus progress. |
| GET | `/:slug` | Detail: resource, attribution, the caller's bookmark/progress state, and related resources. |
| POST | `/:slug/bookmark` | Save (idempotent). |
| DELETE | `/:slug/bookmark` | Unsave (idempotent). |
| PUT | `/:slug/progress` | Set `in-progress` / `completed` for the caller. |
| POST | `/` | Admin: create. |
| PATCH | `/:slug` | Admin: update. |
| DELETE | `/:slug` | Admin: archive (soft delete). |

Search input is escaped before it reaches the query, so a `q` value cannot inject regex operators. Admin routes go through `requireRole('admin')`, which re-reads the role from MongoDB rather than trusting the token claim.

---

## 6. Frontend

New pages (App Router, under the existing dashboard shell):

- `/dashboard/learn` — catalogue: hero, search box, category chips with counts, difficulty and cost selects, paginated grid, clear-filters control.
- `/dashboard/learn/[slug]` — detail: title, provider, description, metadata grid (category, topic, difficulty, cost, format, provider), the learner's own progress state, source & attribution block with link-check status, and related resources.
- `/dashboard/learn/saved` — "Saved resources & progress": bookmarks plus started/finished resources.

New shared components: `client/components/learn/ResourceCard.tsx` (with save and mark-complete states) and `client/components/learn/RelatedResources.tsx`. Query building and label mapping live in `client/lib/resources.ts`.

Contextual integration reuses `RelatedResources`:

- **Project detail** — resources for the project's domain.
- **Roadmap** — resources for the selected milestone, falling back to the roadmap's domain mapping (`server/src/data/domainResourceMap.ts`) when no tag matches literally.
- **Interview prep** — interview-focused resources.
- **Language / domain** — the resource detail page and the recommendations endpoint.

The section is reachable from the sidebar ("Explore & learn") and follows the existing design system (same cards, chips, focus styles and mountain background). It is responsive: the grid collapses to a single column and the filter row wraps on small screens.

Bookmarks and completion are optimistic in the UI but server-owned: the card reflects what the API returned, so a failed write does not leave a fake "saved" state. Completion here is deliberately *not* the roadmap progress model and awards no XP.

---

## 7. Operations

```bash
cd server
npm run seed:resources        # idempotent: upsert by slug, never touches bookmarks/progress/validation
npm run validate:resources    # live URL check + writes validation state
```

`seed:resources` prints what it did:

```
[Seed] Categories: 8 (8 new). Resources: 158 new, 0 updated, 158 active in catalogue.
```

There is no runtime dependence on the awesome repositories: the catalogue is versioned data, so a network outage or an upstream README rewrite cannot break the page.

---

## 8. Verification

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `npm test` (server) | **96/96 passing**, 28 suites (14 new in `resources.api.test.ts`) |
| Backend typecheck | `tsc --noEmit` | clean |
| Backend build | `npm run build` | success |
| Frontend tests | `npm test` (client) | **50/50 passing**, 8 files (new `lib/__tests__/resources.test.ts`) |
| Frontend typecheck | `tsc` | clean |
| Lint | `next lint` | clean |
| Production build | `next build` | success — `/dashboard/learn` 5.17 kB, `/dashboard/learn/[slug]` 4.88 kB, `/dashboard/learn/saved` 4.17 kB |
| URL validation | `npm run validate:resources` | 152 reachable / 6 blocked / 0 unreachable |

The backend suite covers authentication requirements, search escaping, every filter, pagination, detail lookup, bookmark add/remove and idempotency, **bookmark isolation between two users**, progress persistence and update, admin-only writes, and recommendation fallback. The frontend unit tests cover query building and label mapping.

Browser walkthrough (real account through the normal `/register` flow, local database):

- `/dashboard/learn` renders all 158 resources, 8 category chips with correct counts, 12 cards per page, "page 1 of 14".
- Search `python` → 23 resources, page 1 of 2.
- Difficulty = Advanced → 35 resources; Cost = Paid → 1 resource (Designing Data-Intensive Applications).
- Saving "The Python Tutorial" flips the card to "Remove … from saved" and survives a reload.
- Marking it complete flips the card to "Completed"; the saved page lists it under Completed (1) with the completion date.
- `/dashboard/learn/python-tutorial` renders metadata, attribution with the originating list and the link-check result, and 6 related resources.
- Browser console showed no errors during these flows (only the expected dev-mode API-base warning and Fast Refresh notices).

Not verified in a browser: the admin create/edit/archive screens (covered by API tests only), and multi-account isolation in the UI (covered by the API test that proves one user's bookmarks are invisible to another).

---

## 9. Limitations and follow-ups

1. **Atlas is unreachable from this machine.** `cluster0.hfvnsrx.mongodb.net` fails SRV lookup (`querySrv ECONNREFUSED`), and the fallback resolver shows the client IP is not whitelisted. All seeding, validation storage and verification above therefore ran against the local MongoDB (`mongodb://127.0.0.1:27017/codeverse`). `.env` was not modified — the local URI was passed on the command line only. Pointing the app at Atlas needs the current IP whitelisted (or the connection string updated) before `seed:resources` will work there.
2. **Firebase admin credentials are absent** (`FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`), so accounts created through the API cannot be used to sign in to the browser app; browser accounts were created via `/register`.
3. **Six URLs answer 403 to automated clients.** They are live resources, recorded as `blocked`; a human visiting them sees the page. They are not counted as reachable.
4. **`validate:resources` only persists results when `MONGODB_URI` is set.** With `.env` pointing at an unreachable cluster the check runs and prints, but warns that it could not store results. Run it with the working URI when you want the detail page's "link checked" line populated.
5. **Catalogue growth is manual.** New resources are added as seed entries (or through the admin API) and then validated; there is no scheduled re-validation. A cron entry running `validate:resources` would keep the link-check data fresh.
6. Nothing was committed or pushed, per the task constraints.
