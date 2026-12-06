# CodeVerse — Master Documentation

> **This is the single source of truth for the CodeVerse project.**
> It replaces all earlier `docs/*.md` reports. Where an older report and the source code
> disagree, **the source code wins**; superseded information is marked *historical*.
>
> **Document version:** 1.3 · **Refreshed:** 6 December 2026 · Phase 8.6 remediation
> **Evidence base:** consolidated from the previous 37 documents in `docs/`, plus
> `server/src/**` and `client/**` as they exist at the time of writing.
> No secret values (passwords, API keys, tokens, connection strings) appear in this file.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Complete Project Architecture](#3-complete-project-architecture)
4. [Complete Folder Structure](#4-complete-folder-structure)
5. [Complete Features Explanation](#5-complete-features-explanation)
6. [Database Documentation](#6-database-documentation)
7. [Authentication and Security](#7-authentication-and-security)
8. [AI Integration](#8-ai-integration)
9. [API Documentation](#9-api-documentation)
10. [UI and Design System](#10-ui-and-design-system)
11. [Environment Configuration](#11-environment-configuration)
12. [Installation and Local Development](#12-installation-and-local-development)
13. [Testing Documentation](#13-testing-documentation)
14. [Deployment Guide](#14-deployment-guide)
15. [Development History and Decisions](#15-development-history-and-decisions)
16. [Current Project Status](#16-current-project-status)
17. [Known Bugs and Pending Work](#17-known-bugs-and-pending-work)
18. [Future Roadmap](#18-future-roadmap)
19. [Phase 8 Audit and Production Readiness](#19-phase-8-audit-and-production-readiness)
20. [Phase 8.6 Blocker Remediation](#20-phase-86-blocker-remediation)

---

# 1. Project Overview

## 1.1 What is CodeVerse?

CodeVerse is a **learning and career-readiness platform for computer-science students**.
A student picks an industry domain (for example Cyber Security or Data Science), picks a
realistic project inside that domain, generates an AI architecture blueprint and a learning
roadmap, writes code in a browser workspace, asks an AI mentor for help, completes tasks,
and finally publishes a public portfolio that shows verified work, XP and skills.

It is a **monorepo with two applications**:

| Part | What it is | Where it runs |
|---|---|---|
| `client/` | The website and dashboard (Next.js 14, React 18, TypeScript) | `http://localhost:3000` locally |
| `server/` | The REST API (Express 5, Mongoose 9, TypeScript) | `http://localhost:5000/api` locally |
| MongoDB Atlas | The database (database name `codeverse`) | Cloud |
| Firebase Authentication | Identity provider (email/password + Google) | Cloud |
| Google Gemini | The AI provider used for mentor chat, blueprints and code review | Cloud |

## 1.2 What problem does it solve?

Most students learn from disconnected sources: a YouTube course here, a random project idea
there, a portfolio built by hand. CodeVerse connects those steps into one loop:

```
Domain → Project → Blueprint → Roadmap → Build (workspace + AI mentor)
      → Verify a task → Earn XP / skill progress → Public portfolio → Job readiness
```

The value is **structure plus evidence**: every project belongs to a domain, every roadmap
step belongs to a project, and the portfolio page is generated from stored data instead of
being hand-written.

## 1.3 Target audience

- Computer-science / IT students (primary) — the `student` role.
- Faculty members who review student work — the `faculty` role.
- Platform operators — the `admin` role.

Roles are stored in MongoDB on the `User` document and enforced by `requireRole` middleware
(see [§7](#7-authentication-and-security)).

## 1.4 The complete user workflow

| Step | Page (client) | API call | Stored in |
|---|---|---|---|
| 1. Sign up / sign in | `/register`, `/login` | Firebase SDK, then `POST /api/auth/session` | Firebase + `User` |
| 2. Onboarding questionnaire | `/onboarding` | `POST /api/auth/onboard` | `User.careerGoal`, `experienceLevel`, `knownTechnologies`, `onboarded` |
| 3. Dashboard | `/dashboard` | `GET /api/gamification/stats`, `GET /api/projects?sort=recommended`, `GET /api/gamification/activity` | `User`, `Project`, `XpEvent` |
| 4. Browse 16 domains | `/dashboard/domains` | `GET /api/domains` | `Domain` |
| 5. Open a domain, pick a project | `/dashboard/domains/[slug]`, `/dashboard/projects` | `GET /api/domains/:slug/projects`, `GET /api/projects` | `Project` |
| 6. Read the project brief | `/projects/[projectId]` | `GET /api/projects/:id` | `Project` |
| 7. Generate an architecture blueprint | `/projects/[projectId]/blueprint` | `POST /api/ai/project-blueprint` | `Blueprint` (saved) |
| 8. Follow a roadmap and start it | `/dashboard/roadmap` | `POST /api/progress/start`, `GET /api/progress/me` | `Enrollment` |
| 9. Build in the workspace + ask the mentor | `/projects/[projectId]/workspace` | `POST /api/mentor/ask`, `POST /api/mentor/verify`, `POST /api/evaluator/review` | Gemini only — replies are **not** stored |
| 10. Complete a roadmap task | `/dashboard/roadmap` | `POST /api/progress/tasks/complete` | `Enrollment`, `XpEvent`, `User.xp` |
| 11. Explore & Learn catalogue | `/dashboard/learn` | `GET /api/resources`, bookmarks, progress | `LearningResource`, `UserBookmark`, `UserResourceProgress` |
| 12. Practise interviews / job market | `/dashboard/interview`, `/dashboard/readiness` | `GET /api/integrations/interview/questions`, `/jobs` | Nothing (cached upstream data) |
| 13. Community | `/dashboard/community` | `GET/POST /api/community/posts` … | `CommunityPost` |
| 14. Public portfolio | `/portfolio/[username]` | `GET /api/portfolio/:identifier` (public) | `User` + populated projects |
| 15. Admin | `/dashboard/admin` | `GET /api/admin/overview` (admin/faculty only) | read-only aggregates |

## 1.5 Vision and future goals

The product vision is a **single, verifiable path from "I want to be a developer" to
"here is proof that I can build"**. Concretely the intended end state (not all built today)
is: persistent learning loop (submissions, roadmap state, skill evidence), AI assistance that
never fabricates a pass, a portfolio backed by verified work, and career tooling (interview
prep, resume analysis, job readiness) in the same dashboard.

Honesty rule used throughout this document: a feature is only described as **completed** when
both the UI and the API path exist and are wired to the database.

---

# 2. Technology Stack

Every technology below is actually present in the repository. "Why" explains the reason it is
used in this project, not a general marketing claim.

## 2.1 Frontend

| Technology | Version | What it is | Where in CodeVerse | Why / role |
|---|---|---|---|---|
| **Next.js** | 14.2.35 (App Router) | React framework with file-based routing, server-side rendering and static export per route | All of `client/app/**` | Gives SEO-friendly public pages (`/`, `/domains/[slug]`, `/portfolio/[username]`) and a dashboard in one codebase |
| **React** | 18 | UI library (components, hooks, state) | Every component | Component model for the dashboard and workspace |
| **TypeScript** | 5.x | Typed JavaScript | `client/**/*.ts(x)` | Catches type errors at build time (`tsc --noEmit` is part of verification) |
| **Tailwind CSS** | 3.x | Utility-first CSS framework | `client/tailwind.config.ts`, all `className`s | Design tokens (ink/ivory/forest/sage) mapped to utility classes |
| **next/font (Bodoni Moda)** | — | Self-hosted variable font loader | `client/app/layout.tsx` | One typeface for the whole product; variable weights 400–900 |
| **GSAP + Lenis** | see `client/package.json` | Animation and smooth-scroll libraries | `components/SmoothScroll.tsx`, `components/Hero.tsx` | Hero carousel and scroll motion; loaded lazily so they never block first paint |
| **`@monaco-editor/react`** | see `package.json` | Code editor component | `/projects/[projectId]/workspace` | Student writes code without leaving the app (code is **not** persisted) |
| **Custom SVG charts** | in-house, no chart library | Chart rendering | `/dashboard/analytics` (radar + summary) | Visualise skill radar and XP without another dependency |

## 2.2 Backend

| Technology | Version | What it is | Where | Why / role |
|---|---|---|---|---|
| **Node.js + Express** | Express 5.2 | HTTP server and routing | `server/src/app.ts`, `server/src/index.ts` | Small, explicit REST surface; 15 route groups |
| **TypeScript** | 5.x | Types | `server/src/**` | Shared contracts, compile-time safety |
| **Mongoose** | 9.x | ODM (schema layer) for MongoDB | `server/src/models/*` | Schema validation, indexes, population |
| **Zod-free custom validator** | in-house | `middleware/validate.ts` | All write routes | Per-field type/length/enum checks, unknown keys stripped |
| **tsx / ts-node (dev)** | — | TypeScript runner | `npm run dev` | Restart-friendly local development |
| **Node test runner + ts-node + mongodb-memory-server** | dev | Test runner, HTTP assertions, in-memory database | `server/src/__tests__/**` | 121 backend tests (Phase 8.5 run) |
| **bcrypt** | — | Password hashing | `models/User.ts` pre-save hook | Hashed local passwords (cost 10) |
| **jsonwebtoken** | — | Signs the app's own session JWT (HS256) | `middleware/auth.ts`, `auth.controller.ts` | Stateless API sessions |
| **firebase-admin** | ^14.5.1 | Verifies Firebase ID tokens | `services/firebaseIdToken.ts` | Server-side proof of Google/email identity |

## 2.3 Database

**MongoDB Atlas** (cloud, database name `codeverse`) via Mongoose. Document model fits the
nested data (a user owns skills, badges, completed projects, bookmarks).

- Configuration is read from `MONGODB_URI` (`config/env.ts`, fail-fast).
- `config/db.ts` connects **before** the server starts listening; a failure exits the process
  with a redacted error (no URI in logs).
- Development-only escape hatch: `ALLOW_LOCAL_FALLBACK=true` connects to a local `mongod`
  instead of failing. It is ignored in production and off by default.
- `/api/health` reports `{ status, database, databaseName }`.

## 2.4 Authentication

**Firebase Authentication** (project per `.env`; the client docs record `codeverse-ffed1`,
the root template shows a different placeholder — always read the real value from `.env`):

- Email/password sign-up and sign-in (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`).
- Google sign-in (`GoogleAuthProvider` + `signInWithPopup`).
- The client obtains a **Firebase ID token**; the server verifies it with the Firebase Admin
  SDK (`verifyIdToken`) and maps it to an existing MongoDB user.
- The server then issues its **own JWT** (HS256, 7 days) which the client sends as
  `Authorization: Bearer <token>`.

Why two layers: Firebase owns credentials and provider flows; the app JWT keeps the API
stateless and lets the server attach its own role/permission model.

## 2.5 AI integration

**Google Gemini** via `@google/generative-ai`, model `gemini-2.5-flash` (overridable with
`GEMINI_MODEL`), server-side only. All AI calls go through one gateway
(`services/aiGateway.ts`) so timeout, retry and error mapping are consistent. See [§8](#8-ai-integration).

## 2.6 UI and styling

- Tailwind + CSS custom properties (three token layers: primitive → semantic → component) in
  `client/app/globals.css`.
- One typeface (Bodoni Moda, variable) with deliberate weights (h1 730, h2 680, h3 650, h4 620,
  body 500, buttons 600).
- A fixed mountain background image with translucent veils for AA contrast.
- Five adapted Uiverse.io components (Switch, Jelly Button, Neumorphic Input, Star Button,
  Sign-in card), MIT-licensed and re-skinned to the CodeVerse palette.
- Accessibility: focus rings, `aria` state on the switch, reduced-motion support, reveal-on-scroll
  that is visible by default.

## 2.7 Deployment (current state)

| Piece | Status |
|---|---|
| Local development | Working (client 3000, API 5000) |
| Database | MongoDB Atlas reachable from the dev machine; verified 25 Nov 2026 |
| Frontend hosting | **Not deployed** — no production URL yet |
| Backend hosting | **Not deployed** — no production URL yet |
| Firebase authorised domains | `localhost`, `codeverse-ffed1.firebaseapp.com`, `codeverse-ffed1.web.app` |

Deployment is therefore *planned*. The code is deployment-shaped (env-driven config, CORS
allowlist, health endpoint, security headers) but no hosting provider is configured.

## 2.8 External services (all server-side, no browser keys)

| Service | Used for | Auth | Cache |
|---|---|---|---|
| GitHub REST API | Reference repositories on a project page | Optional `GITHUB_TOKEN` | 30 min TTL |
| Stack Exchange API | Interview questions for a technology | Optional `STACKEXCHANGE_KEY` | TTL cache |
| Arbeitnow job board | Live job listings for `/dashboard/readiness` | None | 30 min (whole board fetched once) |
| dev.to (Forem) API | "Developer reading" on the community page | None | TTL cache |

All four are proxied through `server/src/services/externalApis.ts` so the browser never calls a
third party, responses are plain-text hardened, and per-user rate limits apply. Cache entries use a
structured, versioned key — `v2|provider|resource|scope|sorted-params` with every value
URI-encoded — so two different searches can never share an entry, and a personalized result is
scoped to its user instead of being served to everyone. Cached values are shape-validated on read,
not blind-cast.

---

# 3. Complete Project Architecture

## 3.1 High-level system diagram

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js 14 client)"]
    Pages["Pages / App Router"]
    Ctx["AuthContext<br/>(Firebase session)"]
    Api["lib/api.ts<br/>(fetch wrapper)"]
  end

  subgraph Firebase["Firebase Authentication"]
    FB["Email/password + Google"]
  end

  subgraph API["Express 5 API (server/)"]
    MW["Middleware<br/>requestId · security headers · CORS<br/>JSON 256kb · access log"]
    Auth["authenticate<br/>requireRole"]
    Routes["15 route groups"]
    Ctrl["Controllers"]
    Svc["Services<br/>aiGateway · xpService<br/>skillService · externalApis"]
  end

  subgraph Data["MongoDB Atlas — codeverse"]
    Models["11 Mongoose schemas"]
  end

  subgraph AI["Google Gemini"]
    Gemini["gemini-2.5-flash"]
  end

  Pages --> Ctx --> FB
  Pages --> Api -- "HTTPS + Bearer JWT" --> MW --> Auth --> Routes --> Ctrl
  Ctrl --> Svc
  Svc --> Models
  Svc -- "server-side key" --> Gemini
  Ctrl --> Models
  Ctx -. "ID token" .-> Auth
```

## 3.2 Frontend architecture

- **App Router, route groups by purpose:**
  - *Marketing / public*: `/`, `/demo`, `/domains/[slug]`, `/domains/[slug]/projects`,
    `/portfolio/[username]`, `/privacy`, `/terms`, `/login`, `/register`.
  - *Onboarding*: `/onboarding`.
  - *Dashboard (protected)*: everything under `/dashboard/*`, wrapped in
    `components/DashboardLayout.tsx`, which wraps `components/ProtectedRoute.tsx`.
- **State:** React local state + `context/AuthContext.tsx`. No Redux/Zustand.
  `AuthContext` owns the Firebase session, registers a token provider for `lib/api.ts`, and
  caches a session snapshot in `localStorage` (`cv:session:<uid>`) so a transient network
  failure does not sign the user out.
- **Data fetching:** `lib/api.ts` `apiFetch()` — one place that resolves the bearer token,
  adds JSON headers, parses errors into `ApiError`, and handles 401 by clearing the session.
- **Shells:** `ProtectedRoute` shows a session spinner while Firebase restores, redirects
  signed-out visitors to `/login`, and sends signed-in visitors away from `/login` / `/register`.
- **Rendering strategy:** public marketing/domain pages render server-side for SEO; dashboard
  pages are client components that fetch after auth resolves.

## 3.3 Backend architecture

Layered, one direction only: `routes → middleware → controller → service → model`.

```
src/index.ts        boots: env validation → DB connect → app.listen
src/app.ts          builds the Express app (exported for tests)
src/config/         env.ts (fail-fast config), db.ts (connection)
src/middleware/     auth, validate, rateLimit, security, requestLog, error, requestId
src/routes/         15 routers, one per feature group
src/controllers/    request/response handling, no business rules
src/services/       aiGateway, mentorModes, skillService, xpService, externalApis,
                    firebaseIdToken, firebaseAccount
src/models/         8 files / 11 schemas
src/data/           learning-resource catalogue seed data
src/scripts/        seed + validation scripts
```

Cross-cutting middleware order in `app.ts`: `requestId → securityHeaders → CORS →
express.json({limit:'256kb'}) → requestLog → routes → notFoundHandler → errorHandler`.
That ordering is what gives every response a request id, consistent error shape and no stack
traces in production.

## 3.4 Authentication flow (request level)

```mermaid
sequenceDiagram
  participant U as User
  participant C as Next.js client
  participant F as Firebase Auth
  participant A as Express API
  participant D as MongoDB

  U->>C: email + password (or "Continue with Google")
  C->>F: signInWithEmailAndPassword / signInWithPopup
  F-->>C: Firebase user + ID token
  C->>A: POST /api/auth/session (Bearer: Firebase ID token)
  A->>A: verifyIdToken (signature, aud, iss, exp)
  A->>D: find User by firebaseUid, else by verified email
  D-->>A: user document (role, onboarded)
  A-->>C: { token: <app JWT, 7d>, user }
  C->>C: store token, cache session snapshot
  C->>A: GET /api/auth/me (Bearer: app JWT)
  A->>A: jwt.verify (HS256, JWT_SECRET)
  A->>D: load user (fresh role)
  A-->>C: profile
```

Two token types are accepted by `authenticate`: the app JWT (normal path) and a raw Firebase
ID token (fallback, routed by the unverified `iss` claim then fully verified). A Firebase
identity is only mapped to an **existing** MongoDB user; no profile is created on that path.

## 3.5 AI request flow

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Express API
  participant L as aiLimiter
  participant G as aiGateway
  participant M as Gemini

  C->>A: POST /api/mentor/ask { mode, userMessage, codeSnippet }
  A->>L: per-user hourly + daily bucket
  L-->>A: allowed
  A->>A: validate + clamp input (length caps, delimiters)
  A->>G: generate(prompt, timeout)
  G->>M: generateContent (gemini-2.5-flash)
  M-->>G: text
  G-->>A: text or typed error (503 AI_UNAVAILABLE / timeout)
  A->>A: parse & schema-check JSON where required
  A-->>C: structured reply (not persisted)
```

## 3.6 Database access flow

```mermaid
flowchart LR
  Req["HTTP request"] --> Auth["authenticate → req.user"]
  Auth --> Ctrl["Controller"]
  Ctrl -->|"scoped query<br/>userId from token, never body"| Model["Mongoose model"]
  Model --> Mongo[("MongoDB Atlas")]
  Mongo --> Model --> Ctrl --> Res["JSON response"]
```

Rules enforced in code: the caller's id always comes from the verified token; update
documents are built from an allowlist; XP and skills are written only by
`services/xpService.ts` and `services/skillService.ts`.

## 3.7 End-to-end data flow example — "complete a roadmap task"

1. The roadmap page calls `POST /api/progress/tasks/complete` with `{ projectId, taskId }`.
2. `authenticate` resolves `req.user`; `progress.controller` loads the caller's `Enrollment`.
3. The task is marked complete on the enrollment (server-side state, not the client's word).
4. `skillService` raises the linked skill score (clamped 0–100, earned-only).
5. `xpService` writes an `XpEvent` with a `dedupeKey` (`user + action + resource`), applies the
   XP with an atomic update, recomputes the level (200 XP per level) and clamps at 0.
6. The response returns the new XP/level; the dashboard re-reads `GET /api/gamification/stats`,
   and `/portfolio/[username]` later reads the same stored state.

If step 5 were called twice with the same key, the unique index makes it a no-op — that is how
double-awarding is prevented.
---

# 4. Complete Folder Structure

## 4.1 Repository root

| Path | Purpose |
|---|---|
| `client/` | Next.js frontend application |
| `server/` | Express API application |
| `docs/` | Documentation (this file) |
| `README.md` | Short project intro and run instructions (kept, not part of `docs/`) |
| `CLAUDE.md` | Agent/contributor instructions for the repo (kept) |
| `.env.example` | Placeholder template for both apps — **no real values** |
| `skills-lock.json` | Pins the `landing-page-design` agent skill used for the UI pass |
| `.agents/skills/landing-page-design/SKILL.md` | The design skill read before UI work |

## 4.2 `client/` (Next.js)

```
client/
├── app/
│   ├── layout.tsx              root layout: fonts, GlobalBackground, SmoothScrollMount, providers
│   ├── globals.css             3-layer design tokens + base typography + reveal CSS
│   ├── page.tsx                landing page composition
│   ├── demo/page.tsx           scripted product walkthrough (no API calls)
│   ├── login/page.tsx          SignInCard + Google sign-in
│   ├── register/page.tsx       email/password sign-up
│   ├── onboarding/page.tsx     goal / experience / technologies form
│   ├── privacy/page.tsx        privacy policy
│   ├── terms/page.tsx          terms of use
│   ├── dashboard/              protected area (see list below)
│   ├── projects/[projectId]/   brief, blueprint/, workspace/
│   ├── domains/[slug]/         public domain detail + projects
│   └── portfolio/[username]/   public portfolio
├── components/
│   ├── DashboardLayout.tsx     authenticated shell (sidebar, profile menu, sign-out)
│   ├── ProtectedRoute.tsx      client-side guard (UX only; the server is the real gate)
│   ├── GlobalBackground.tsx    fixed mountain artwork + veils
│   ├── SmoothScroll.tsx        Lenis controller (listens for `cv:smooth-scroll`)
│   ├── SmoothScrollMount.tsx   idle-loads the scroll/animation layer
│   ├── GlobalAiCopilot.tsx     floating mentor chat available everywhere
│   ├── Navbar.tsx / Hero.tsx / About.tsx / Tagline.tsx / HowItWorks.tsx
│   ├── Domains.tsx / Features.tsx / CTA.tsx / Footer.tsx / WatchDemo.tsx
│   ├── auth/                   AuthShell, SignInCard, GoogleSignInButton, signin.css
│   └── ui/                     Button, Card, Badge, Field, Switch, Spinner,
│                               EmptyState, PageHeader, Reveal, JellyButton,
│                               StarButton, uiverse.css
├── context/AuthContext.tsx     Firebase session, token provider, session cache
├── lib/
│   ├── firebase.ts             lazy Firebase app/auth, env-only config (no fallbacks)
│   ├── api.ts                  apiFetch, ApiError, setAuthTokenProvider
│   └── usePrefersReducedMotion.ts
├── __tests__/                  Vitest suites (53 tests)
├── public/                     backgrounds/, icons, static art
├── next.config.mjs             security headers, CSP (report-only), cache policy
├── tailwind.config.ts          design tokens
└── package.json                dev / build / start / lint / test scripts
```

Dashboard pages (`client/app/dashboard/`): `page.tsx` (home), `domains/` (+`[slug]`),
`projects/`, `roadmap/`, `my-projects/`, `learn/`, `mentor/`, `skills/`, `interview/`,
`readiness/`, `resume/`, `leaderboard/`, `community/`, `analytics/`, `settings/`, `admin/`.

Connections worth knowing: `layout.tsx` mounts the background and scroll layer once;
`DashboardLayout` is the only place the sidebar lives; `lib/api.ts` is the only module that
talks to the API; `AuthContext` is the only module that talks to Firebase.

## 4.3 `server/` (Express)

```
server/
├── src/
│   ├── index.ts               boot sequence (env → DB → listen), graceful shutdown
│   ├── app.ts                 express app factory (used by tests)
│   ├── config/
│   │   ├── env.ts             typed, validated config; fails fast
│   │   └── db.ts              mongoose connect, name logging, opt-in local fallback
│   ├── middleware/
│   │   ├── auth.ts            authenticate + requireRole (DB re-read)
│   │   ├── validate.ts        field/type/length/enum checks, unknown keys stripped
│   │   ├── rateLimit.ts       in-memory fixed windows + standard headers
│   │   ├── security.ts        nosniff, DENY, referrer, CORP, HSTS in prod
│   │   ├── requestId.ts       correlation id per request
│   │   ├── requestLog.ts      structured JSON access log
│   │   └── error.ts           AppError, 404 handler, central error handler
│   ├── routes/                14 feature routers + /api/health in app.ts
│   ├── controllers/           one per feature group (+ shared helpers)
│   ├── services/
│   │   ├── aiGateway.ts       single Gemini entry point: timeout, retry, error mapping
│   │   ├── mentorModes.ts     7 mode system prompts + output contracts
│   │   ├── xpService.ts       ONLY writer of XP/level; dedupe keys; ledger
│   │   ├── skillService.ts    ONLY writer of skill scores; clamped, earned-only
│   │   ├── externalApis.ts    GitHub / StackExchange / Arbeitnow / dev.to + TTL cache
│   │   ├── firebaseIdToken.ts Firebase Admin verification + error codes
│   │   └── firebaseAccount.ts Firebase account lookup helper
│   ├── models/                User, Project, Domain, CommunityPost, Blueprint,
│   │                          Enrollment, XpEvent, LearningResource (+3 related)
│   ├── data/                  learningResources.ts (+ PartA/PartB seed data)
│   ├── scripts/               seedDomains, seedProjects, seedResources,
│   │                          validateResources, shared seed helpers
│   └── __tests__/             Node test-runner suites (115 tests)
├── .env.example               placeholder variable documentation
├── tsconfig.json
└── package.json               dev / build / start / seed / test / lint scripts
```

## 4.4 Request path through the server (one-line map)

`routes/*.ts` (path + middleware) → `controllers/*.ts` (validate input, shape response) →
`services/*.ts` (business rules, AI, XP, external APIs) → `models/*.ts` (MongoDB).
Nothing goes the other way: models never import controllers, services never touch `req`/`res`.

---

# 5. Complete Features Explanation

Each feature uses the same nine headings:
**(1)** what it is · **(2)** why a user uses it · **(3)** how it works · **(4)** frontend ·
**(5)** backend · **(6)** database · **(7)** AI/external · **(8)** status · **(9)** how to test.

Status labels: **Completed**, **Partially Completed**, **Pending** (designed, not built),
**Not Implemented**, **Needs Verification**.

---

## 5.1 Registration and email/password login

1. **What:** Create an account and sign in with an email and password.
2. **Why:** The entry point to the platform; identifies the learner on every request.
3. **How:** The client calls the Firebase SDK, receives an ID token, and sends it to
   `POST /api/auth/session`. The server verifies the token, finds or creates the MongoDB
   profile, and returns the app JWT.
4. **Frontend:** `app/register/page.tsx`, `app/login/page.tsx`, `components/auth/SignInCard.tsx`,
   `components/auth/AuthShell.tsx`, `context/AuthContext.tsx`.
5. **Backend:** `routes/auth.routes.ts`, `controllers/auth.controller.ts`
   (`register`, `login`, `session`), `middleware/rateLimit.ts`, `services/firebaseIdToken.ts`.
6. **Database:** `User` (email, fullName, password hash for legacy local accounts, firebaseUid,
   role, onboarded, xp, level).
7. **AI/external:** Firebase Authentication only.
8. **Status:** **Completed.** Error mapping is deliberate: `auth/invalid-credential`,
   `auth/user-not-found` and `auth/wrong-password` all show exactly
   `Email or password is incorrect`; `auth/email-already-in-use` shows
   `User already exists. Please sign in`.
9. **How to test:** Sign up with a fresh email → redirect to `/onboarding` or `/dashboard`.
   Wrong password → exact message above, no token stored.

## 5.2 Google Sign-In

1. **What:** One-click sign-in with a Google account via a Firebase popup.
2. **Why:** Removes password friction and provides a verified email.
3. **How:** `signInWithPopup(new GoogleAuthProvider())` with `prompt: 'select_account'`. The ID
   token goes to `POST /api/auth/google`; the server verifies signature, audience and issuer,
   then matches `firebaseUid` first and a **verified** email second.
4. **Frontend:** `components/auth/GoogleSignInButton.tsx` (rendered by `SignInCard` and the
   register page).
5. **Backend:** `controllers/auth.controller.ts` (`googleAuth`), `services/firebaseIdToken.ts`,
   `middleware/auth.ts`.
6. **Database:** `User.firebaseUid` (sparse unique index), `email`, `photoUrl`.
7. **AI/external:** Firebase + Google identity provider.
8. **Status:** **Completed** (verification is real and fails closed). Popup-cancelled and
   popup-blocked are handled distinctly. The deployed origin must be in Firebase's authorised
   domains.
9. **How to test:** "Continue with Google" → complete the popup → `/dashboard`. Close the popup
   immediately → no error banner. A forged `POST /api/auth/google { email }` without a token
   must return 401 (regression test exists).

## 5.3 Session restore and logout

1. **What:** Staying signed in across reloads; signing out cleanly.
2. **Why:** No re-login on every navigation; a shared machine must be safe to leave.
3. **How:** `onAuthStateChanged` drives the context; on restore it waits for `authStateReady()`
   so the first API call is already authenticated. A session snapshot (`cv:session:<uid>`)
   survives a transient network failure but is cleared on a real 401. `logout()` calls Firebase
   `signOut()`, clears tokens and replaces the route.
4. **Frontend:** `context/AuthContext.tsx`, `components/ProtectedRoute.tsx`,
   `components/DashboardLayout.tsx` (profile menu + sidebar sign-out).
5. **Backend:** `GET /api/auth/me` (validates the JWT, returns fresh role/onboarded state).
6. **Database:** `User` read only.
7. **AI/external:** Firebase session.
8. **Status:** **Completed** (sign-out race fixed in the 5 Nov performance/sign-out pass).
9. **How to test:** Reload a dashboard page → no login flash. Sign out → `/login`; press Back →
   still redirected.

## 5.4 Onboarding questionnaire

1. **What:** Three setup questions: career goal, experience level, known technologies.
2. **Why:** Personalises recommendations and mentor answers; gates the dashboard.
3. **How:** `POST /api/auth/onboard` validates and stores the answers with `onboarded: true`.
   `ProtectedRoute` uses `requireOnboarded` to send incomplete profiles to `/onboarding`.
4. **Frontend:** `app/onboarding/page.tsx`.
5. **Backend:** `auth.controller.onboard` + `middleware/validate.ts`.
6. **Database:** `User.careerGoal`, `experienceLevel`, `knownTechnologies[]`, `onboarded`.
7. **AI/external:** None.
8. **Status:** **Completed.**
9. **How to test:** New account → forced to `/onboarding`; submit → `GET /api/auth/me` shows
   `onboarded: true`; dashboard becomes reachable.

## 5.5 Dashboard

1. **What:** The learner's home: XP/level/streak, recommended projects, recent activity, quick
   links.
2. **Why:** One glance at "where am I and what next".
3. **How:** Parallel reads after auth resolves: gamification stats, recommended projects,
   recent activity.
4. **Frontend:** `app/dashboard/page.tsx`, `components/EmptyState.tsx`, skeleton loaders.
5. **Backend:** `GET /api/gamification/stats`, `GET /api/gamification/activity`,
   `GET /api/projects?sort=recommended`.
6. **Database:** `User`, `Project`, `XpEvent`.
7. **AI/external:** None.
8. **Status:** **Completed**, with honest gaps: activity is empty until XP events exist, and
   streak stays 0 because nothing increments it (§17).
9. **How to test:** Fresh user → Level 1, 0 XP, recommended cards, empty-state panels.

## 5.6 Domain catalogue (16 domains)

1. **What:** Curated career domains (Cyber Security, Data Science, Cloud Computing, AI/ML, …)
   with description, skills, market info and linked projects.
2. **Why:** Gives the student a map instead of a blank page.
3. **How:** Listing is authenticated; the detail endpoint is public so marketing pages can render
   a domain without login. Project lists are filtered by domain slug.
4. **Frontend:** `app/dashboard/domains/page.tsx`, `app/dashboard/domains/[slug]/page.tsx`,
   `app/domains/[slug]/page.tsx`, `app/domains/[slug]/projects/page.tsx`,
   `components/Domains.tsx` (landing grid).
5. **Backend:** `routes/domain.routes.ts` → `controllers/domain.controller.ts`
   (`getAllDomains`, `getDomainBySlug`, `getProjectsByDomain`).
6. **Database:** `Domain` (16 documents), `Project.domain` reference.
7. **AI/external:** None.
8. **Status:** **Completed** for read; **Not Implemented** for admin CRUD (domains are seeded).
9. **How to test:** `GET /api/domains` with a token → 16 items; `GET /api/domains/cybersecurity`
   without a token → 200; unknown slug → 404.

## 5.7 Project library and project detail

1. **What:** Searchable, filterable catalogue of realistic projects with briefs, tech stacks,
   difficulty and deliverables.
2. **Why:** Turns a domain choice into a concrete thing to build.
3. **How:** `GET /api/projects` supports `search`, `domain`, `difficulty`, `sort` (including
   `recommended`). Search input is regex-escaped and length-capped. Detail resolves by id **or**
   slug.
4. **Frontend:** `app/dashboard/projects/page.tsx`, `app/projects/[projectId]/page.tsx`,
   `app/dashboard/my-projects/page.tsx`.
5. **Backend:** `routes/project.routes.ts` → `controllers/project.controller.ts`.
6. **Database:** `Project` (6 documents).
7. **AI/external:** GitHub reference repositories on the detail page
   (`GET /api/integrations/github/repos`).
8. **Status:** **Completed** (read-only; no admin CRUD, no user-created projects).
9. **How to test:** Filter by domain → counts change; search `.*` → no crash and no full scan;
   open a project → brief renders and reference repos appear (or a clean unavailable state).

## 5.8 AI Project Blueprint

1. **What:** A generated architecture plan: phases, components, data model, milestones, risks.
2. **Why:** The blank page is the main reason students abandon projects.
3. **How:** `POST /api/ai/project-blueprint { projectId }` builds a prompt from the project
   document, calls Gemini through `aiGateway`, validates the JSON response and **saves it** as a
   `Blueprint`. `GET /api/ai/project-blueprint/:projectId` returns the saved copy.
4. **Frontend:** `app/projects/[projectId]/blueprint/page.tsx` (entry point: the Star Button
   "Launch architecture blueprint").
5. **Backend:** `routes/ai.routes.ts`, `controllers/ai.controller.ts`, `services/aiGateway.ts`.
6. **Database:** `Blueprint` (user + project + generated content + timestamps).
7. **AI/external:** Gemini `gemini-2.5-flash`.
8. **Status:** **Completed**, with two caveats: latency averages ~17 s (some requests exceed the
   timeout and return 502), and if `GEMINI_API_KEY` is missing the controller returns a clearly
   labelled fallback blueprint (`note` field) rather than pretending it was generated.
9. **How to test:** Generate → reload → the same saved blueprint returns without a new AI call.
   Unset the key → response carries the fallback note.

## 5.9 Roadmap generation and roadmap task completion

1. **What:** An ordered learning path for a project, plus per-task completion that earns XP and
   raises skills.
2. **Why:** Converts a blueprint into checkable work.
3. **How:** Roadmap phases come from the saved blueprint. `POST /api/progress/start` creates an
   `Enrollment`; `GET /api/progress/me` and `/:projectId` return state;
   `POST /api/progress/tasks/complete` marks a task done and calls `xpService` + `skillService`.
4. **Frontend:** `app/dashboard/roadmap/page.tsx`, `app/dashboard/my-projects/page.tsx`.
5. **Backend:** `routes/progress.routes.ts` → `controllers/progress.controller.ts`.
6. **Database:** `Enrollment` (per user + project, with task states), `XpEvent`, `User.skills`.
7. **AI/external:** Blueprint content (indirectly Gemini).
8. **Status:** **Partially Completed.** Start/complete/read work and persist; there is no
   standalone `Roadmap` or `Milestone` collection, and no per-task submission artifact.
9. **How to test:** Start a project → `GET /api/progress/me` lists it; complete a task → XP
   increases; repeat the same call → no double award.

## 5.10 AI Mentor (7 modes)

1. **What:** A chat mentor with seven behaviours.
2. **Why:** On-demand help exactly where the student is stuck.
3. **How:** `POST /api/mentor/ask { mode, userMessage, codeSnippet?, taskContext? }`. The mode
   selects a system prompt in `mentorModes.ts`; user content is fenced with delimiters and
   length-capped; the reply is JSON-validated and returned. Replies are **not stored**.
4. **Frontend:** `app/dashboard/mentor/page.tsx`, `components/GlobalAiCopilot.tsx` (floating on
   every page), workspace chat panel.
5. **Backend:** `routes/mentor.routes.ts` → `controllers/mentor.controller.ts` →
   `services/mentorModes.ts` + `services/aiGateway.ts`.
6. **Database:** None (no conversation model).
7. **AI/external:** Gemini.
8. **Status:** **Completed** for all seven modes. Average latency ≈ 2.07 s.
9. **How to test:** Ask the same question in `learn` and `interview` mode → different answer
   shape. Send a 5,000-character message → clamped with a 400/422, not a huge prompt.

| Mode | Purpose | Output shape |
|---|---|---|
| `learn` | Explain a concept with an example | Markdown explanation |
| `debug` | Find the bug in a snippet | Diagnosis + fix |
| `explain` | Explain existing code line by line | Walkthrough |
| `quiz` | Check understanding | Question + answer key |
| `interview` | Mock interview rehearsal | Question, then feedback |
| `project-help` | Unblock the current project | Steps, next actions |
| `career-help` | Path, roles, skills advice | Advice + concrete next steps |

## 5.11 Task verification (mentor "verify")

1. **What:** "Is this task actually done?" — an AI judgement over the student's code and the
   task description.
2. **Why:** Self-reported progress is not evidence.
3. **How:** `POST /api/mentor/verify { taskId, codeSnippet, taskContext }` → Gemini → strict
   JSON `{ isPassed, feedback, score }` with the verdict on a server-side allowlist.
4. **Frontend:** workspace "Verify task" (Star Button) and roadmap task cards.
5. **Backend:** `controllers/mentor.controller.ts` (`verifyTask`).
6. **Database:** None — the verdict is **not persisted**.
7. **AI/external:** Gemini.
8. **Status:** **Partially Completed.** Judgement works; write-back to XP/skills/badges is
   **Not Implemented**. On AI failure the endpoint returns 503 instead of a fake pass (this
   replaced the earlier behaviour that always answered `isPassed: true`).
9. **How to test:** Submit empty code → fail verdict; remove the AI key → 503, never a silent
   pass.

## 5.12 Code review / evaluator

1. **What:** A structured review of a snippet: scores, strengths, issues, suggestions.
2. **Why:** Feedback without waiting for a human reviewer.
3. **How:** `POST /api/evaluator/review { codeSnippet, language, context? }` → Gemini →
   validated review object with an overall score clamped to 0–100.
4. **Frontend:** workspace "Code review" modal.
5. **Backend:** `routes/evaluator.routes.ts` → `controllers/evaluator.controller.ts`.
6. **Database:** None (reviews are not stored).
7. **AI/external:** Gemini.
8. **Status:** **Partially Completed** — generation works; no history, no XP from a review. The
   old fabricated `overallScore: 82` fallback was removed in favour of an honest
   503 / labelled-fallback path.
9. **How to test:** Review a short snippet → scores 0–100 with specific findings; AI unavailable
   → 503, not an invented score.
## 5.13 Workspace (browser build surface)

1. **What:** A code editor with file tabs, a mentor chat panel, and verify/review actions.
2. **Why:** Lets a student build without local setup.
3. **How:** Code lives in React state; the AI panels call the mentor/evaluator endpoints.
4. **Frontend:** `app/projects/[projectId]/workspace/page.tsx`.
5. **Backend:** mentor + evaluator routes only.
6. **Database:** None.
7. **AI/external:** Gemini.
8. **Status:** **Partially Completed.** No persistence: a refresh loses all code, and no
   submission artifact is stored. One of the top follow-ups.
9. **How to test:** Type code, refresh → starter files return (documented limitation).

## 5.14 Explore & Learn (resource catalogue)

1. **What:** 158 curated learning resources across 8 categories (roadmaps 25, languages 30,
   AI/ML 25, university courses 23, learning resources 20, books & documentation 14, interview
   prep 11, project ideas 10).
2. **Why:** A researched, deduplicated list instead of scattered bookmarks.
3. **How:** Documents support search, category/difficulty filters, sorting and pagination. Each
   user can bookmark and record progress (`not-started` → `in-progress` → `completed`). A
   recommendation endpoint ranks resources against the user's domain and skills. Admins can
   create, patch and archive entries (archive = soft delete via `active: false`).
4. **Frontend:** `app/dashboard/learn/page.tsx` (list, filters, Saved tab), resource detail view,
   `components/EmptyState.tsx`.
5. **Backend:** `routes/resources.routes.ts` → `controllers/resources.controller.ts`
   (`listCategories`, `recommendResources`, `listBookmarks`, `listResources`, `getResource`,
   `addBookmark`, `removeBookmark`, `setProgress`, `createResource`, `updateResource`,
   `archiveResource`).
6. **Database:** `LearningResource` (158), `LearningCategory` (8), `UserBookmark`,
   `UserResourceProgress`.
7. **AI/external:** None at runtime (catalogue distilled from CC0/MIT awesome lists; no list
   text copied).
8. **Status:** **Completed**, including admin CRUD and per-user state. URL liveness is stored in
   `validation { status, httpStatus, checkedAt }` by `npm run validate:resources` (last full run:
   152 reachable, 6 blocked by the provider — none classified as dead).
9. **How to test:** Filter by category → counts match the table; bookmark → appears in Saved
   after reload; mark completed → persists; student PATCH on a slug → 403.

## 5.15 Gamification (XP, levels, leaderboard, badges, streak)

1. **What:** Earned XP, a level curve, a leaderboard, badges and a streak.
2. **Why:** Motivation and a visible measure of progress.
3. **How:** `xpService.awardXp({ userId, actionType, resourceId })` writes an `XpEvent` with a
   `dedupeKey`, applies XP atomically, recomputes level (200 XP per level) and clamps at zero.
   Amounts are server-owned:

   | Action | XP |
   |---|---|
   | `task_verified` | 100 |
   | `code_review` | 75 |
   | `sandbox_run` | 20 |
   | `blueprint_view` | 30 |

4. **Frontend:** dashboard stat cards, `/dashboard/leaderboard`, roadmap task completion.
5. **Backend:** `routes/gamification.routes.ts` (`/stats`, `/leaderboard`, `/activity`,
   `/award-xp`), `services/xpService.ts`.
6. **Database:** `User.xp/level/streak/badges`, `XpEvent`.
7. **AI/external:** None.
8. **Status:** **Partially Completed.** Ledger, level curve, leaderboard and history are real and
   tested. `POST /api/gamification/award-xp` is **admin-only**; student-facing award paths are
   roadmap task completion and project completion (badge). **Badges** and **streak** have no
   general write path, so most users stay at defaults.
9. **How to test:** Complete a roadmap task twice → XP rises once; `award-xp` as a student → 403;
   leaderboard ordered by XP.

## 5.16 Analytics

1. **What:** Summary numbers (XP, level, streak, completed projects) and a skill radar.
2. **Why:** Shows where the learner is strong or weak.
3. **How:** `GET /api/analytics/summary` aggregates real counts; `GET /api/analytics/radar`
   returns the user's skill scores.
4. **Frontend:** `app/dashboard/analytics/page.tsx`.
5. **Backend:** `routes/analytics.routes.ts` → `controllers/analytics.controller.ts`.
6. **Database:** `User`, `Project` (counts).
7. **AI/external:** None.
8. **Status:** **Partially Completed.** Counts are real; `weeklyActivity` is returned empty with
   `weeklyActivityAvailable: false` because no per-day series exists. The radar is empty until
   skills are earned.
9. **How to test:** New user → zeros with an explicit "not available" flag, not a fake chart;
   after a completed task → radar has a value.

## 5.17 Community

1. **What:** Discussion posts with replies and upvotes, plus a dev.to reading list.
2. **Why:** Peer help and shared context.
3. **How:** Public read (`GET /api/community/posts`), authenticated writes (`POST /posts`,
   `POST /posts/:id/replies`, `POST /posts/:id/upvote`). Upvotes are one-per-account with a `$ne`
   race guard; writes are rate-limited. The newest 30 posts are returned (no pagination yet).
4. **Frontend:** `app/dashboard/community/page.tsx`.
5. **Backend:** `routes/community.routes.ts` → `controllers/community.controller.ts`.
6. **Database:** `CommunityPost` (author, title, content, tags, replies, upvotes).
7. **AI/external:** dev.to API (server-proxied).
8. **Status:** **Partially Completed.** Read/write paths and tests exist; edit, delete,
   moderation and pagination are **Not Implemented**. XP is no longer awarded from posts (that
   client-claimable path was removed).
9. **How to test:** Create a post → appears at the top; upvote twice → count rises once;
   unauthenticated POST → 401.

## 5.18 Interview preparation

1. **What:** Real high-vote Stack Overflow threads for a technology, plus a CTA into the mentor's
   interview mode.
2. **Why:** Practice material that is not AI-generated filler.
3. **How:** `GET /api/integrations/interview/questions?topic=reactjs` proxies Stack Exchange,
   caches results, and returns titles/metadata only (CC BY-SA attribution with a source link).
4. **Frontend:** `app/dashboard/interview/page.tsx`.
5. **Backend:** `routes/integration.routes.ts` → `controllers/integration.controller.ts` →
   `services/externalApis.ts`.
6. **Database:** None (cache only).
7. **AI/external:** Stack Exchange; Gemini for the mock interview itself.
8. **Status:** **Completed** (this page used to be a 404 sidebar link).
9. **How to test:** Switch topic chips → new questions; upstream failure → friendly unavailable
   state, not a crash.

## 5.19 Career readiness (jobs)

1. **What:** Live job listings for the track the student is preparing for.
2. **Why:** Connects learning to the market.
3. **How:** `GET /api/integrations/jobs?track=frontend` — the server fetches the Arbeitnow board
   once, filters locally and caches for 30 minutes (upstream allows ~50 requests/day).
4. **Frontend:** `app/dashboard/readiness/page.tsx`.
5. **Backend:** `controllers/integration.controller.ts`.
6. **Database:** None.
7. **AI/external:** Arbeitnow.
8. **Status:** **Completed** (also previously a 404 link). Results are capped and attributed.
9. **How to test:** Change track → results change; repeat within 30 minutes → `meta.cached: true`.

## 5.20 Public portfolio

1. **What:** A shareable page (`/portfolio/[username]`) with profile, skills, completed projects
   and links.
2. **Why:** Proof of work for recruiters.
3. **How:** `GET /api/portfolio/:identifier` (username or id) is public and deliberately excludes
   the email address. `GET /api/portfolio/me` and `PUT /api/portfolio/me` handle the owner's own
   data with URL validation (`isSafeHttpUrl`) and length caps.
4. **Frontend:** `app/portfolio/[username]/page.tsx`.
5. **Backend:** `routes/portfolio.routes.ts` → `controllers/portfolio.controller.ts`.
6. **Database:** `User` + populated `completedProjects`.
7. **AI/external:** None.
8. **Status:** **Partially Completed.** The public page works; **no UI** calls
   `PUT /portfolio/me`, so bio/links/skills cannot be edited from the app. An explicit
   `isPublic` opt-in flag is **Not Implemented**.
9. **How to test:** Open a known username → renders with no email in the payload; unknown
   username → 404.

## 5.21 Profile and settings

1. **What:** Account identity display and device-level preferences.
2. **Why:** Comfort/accessibility controls plus a home for future account settings.
3. **How:** Settings store two preferences in `localStorage`: reduce motion
   (`cv:reduce-motion` → `data-motion="reduced"`) and smooth scrolling (`cv:smooth-scroll` →
   Lenis start/stop event). `PATCH /api/auth/me` updates basic profile fields.
4. **Frontend:** `app/dashboard/settings/page.tsx`, `components/ui/Switch.tsx`,
   `components/SmoothScroll.tsx`.
5. **Backend:** `auth.controller.updateProfile`.
6. **Database:** `User` (name/avatar); preferences are local by design.
7. **AI/external:** None.
8. **Status:** **Partially Completed.** Preferences are real and persist; account deletion, email
   change and password change are **Not Implemented**.
9. **How to test:** Toggle reduce motion → animations calm immediately and stay calm after a
   reload; toggle smooth scroll → anchor jumps stop animating.

## 5.22 Admin

1. **What:** A role-gated operations page: platform counts and (for admins) catalogue management.
2. **Why:** Operators need visibility and content control.
3. **How:** `GET /api/admin/overview` requires `authenticate` + `requireRole('admin','faculty')`.
   `requireRole` **re-reads the role from MongoDB** on every request, so a token cannot widen
   privileges. Resource create/patch/archive require `admin`.
4. **Frontend:** `app/dashboard/admin/page.tsx` (students see the server's 403 state).
5. **Backend:** `routes/admin.routes.ts`, plus the admin branches in `routes/resources.routes.ts`.
6. **Database:** All collections (aggregates).
7. **AI/external:** None.
8. **Status:** **Partially Completed.** Authorisation is verified (student → 403). The admin data
   view and moderation actions are **Needs Verification** — no admin account exists in the
   current dataset.
9. **How to test:** Student token on `/api/admin/overview` → 403; admin token → 200 with counts;
   student PATCH on a resource → 403.

## 5.23 Legal pages and error surfaces

1. **What:** `/privacy` and `/terms` pages; 404 and error handling.
2. **Why:** Trust and basic product completeness.
3. **How:** Static Next.js pages; the API returns a consistent JSON 404 and error envelope.
4. **Frontend:** `app/privacy/page.tsx`, `app/terms/page.tsx`.
5. **Backend:** `middleware/error.ts` (`notFoundHandler`, `errorHandler`).
6. **Database:** None.
7. **AI/external:** None.
8. **Status:** **Completed** for privacy/terms and API error envelopes. A custom client
   `not-found.tsx` / `error.tsx` is still missing (Next's default 404 is used).
9. **How to test:** Footer links resolve; `GET /api/unknown` → 404 `{ error: { code: 'NOT_FOUND', requestId } }`.

---

# 6. Database Documentation

## 6.1 MongoDB Atlas overview

| Item | Value |
|---|---|
| Provider | MongoDB Atlas (cloud replica set) |
| Database name | `codeverse` (identical locally, which is why the connected name is logged and exposed) |
| Connection | `MONGODB_URI` (SRV string) read in `config/env.ts`; never printed |
| Driver layer | Mongoose 9 |
| Connect timing | `await connectDB()` **before** `app.listen`; failure exits the process |
| Timeouts | `serverSelectionTimeoutMS` bounded so a dead cluster fails fast instead of hanging |
| Dev fallback | `ALLOW_LOCAL_FALLBACK=true` (default **false**, ignored in production) connects to a local `mongod` and logs a loud warning |
| Health | `GET /api/health` → `{ status, database, databaseName }` |

## 6.2 Models and collections

Eight model files define eleven schemas / collections.

| Model file | Collection purpose | Key fields | Relationships |
|---|---|---|---|
| `User.ts` | The learner/faculty/admin account | `email` (unique), `password` (hashed, legacy local), `firebaseUid` (sparse unique), `fullName`, `username`, `role` (student\|faculty\|admin), `onboarded`, `careerGoal`, `experienceLevel`, `knownTechnologies[]`, `xp`, `level`, `streak`, `badges[]`, `skills[]` (`{ name, score }`), `completedProjects[]`, social links, `lastActiveAt` | Referenced by nearly everything |
| `Domain.ts` | Career domain catalogue | `slug` (unique), `name`, `description`, `icon`, `skills[]`, market/demand info, `order`, `active` | Has many `Project` |
| `Project.ts` | Project catalogue | `slug` (unique), `title`, `domain` (ref), `difficulty`, `techStack[]`, `description`, `objectives[]`, `deliverables[]`, `estimatedHours`, `skills[]`, `order` | Belongs to `Domain` |
| `Blueprint.ts` | Saved AI architecture plan | `user` (ref), `project` (ref), `phases[]`, `components[]`, `dataModel`, `milestones[]`, `risks[]`, `model`, timestamps | Unique per (user, project) |
| `Enrollment.ts` | Started project + task state | `user`, `project`, `status`, `tasks[]` (`{ id, title, completed, completedAt }`), `startedAt`, `completedAt` | Unique per (user, project) |
| `XpEvent.ts` | Immutable XP ledger | `user`, `actionType` (enum), `amount`, `resourceId`, `dedupeKey` (unique), `createdAt` | Append-only |
| `CommunityPost.ts` | Discussion thread | `author`, `title`, `content`, `tags[]`, `replies[]` (`{ author, content, createdAt }`), `upvotes[]`, `createdAt` | Authors are `User` refs |
| `LearningResource.ts` | One catalogue entry | `title`, `slug` (unique), `description`, `category`, `subcategory`, `provider`, `url`, `difficulty`, `pricing`, `format`, `tags[]`, `source`, `sourceUrl`, `attribution`, `licenseNote`, `featured`, `order`, `active`, `validation { status, httpStatus, checkedAt }` | Belongs to a category by slug |
| `LearningCategory.ts` | Catalogue category metadata | `slug` (unique), `label`, `description`, `order`, `icon` | Groups resources |
| `UserBookmark.ts` | Saved resource per user | `user`, `resource`, `createdAt` | Unique per (user, resource) |
| `UserResourceProgress.ts` | Learning progress per resource | `user`, `resource`, `status` (`not-started`\|`in-progress`\|`completed`), `completedAt` | Unique per (user, resource) |

Operationally important indexes: `User.email`, `User.firebaseUid`, `XpEvent.dedupeKey`,
`Enrollment (user, project)`, `UserBookmark (user, resource)`, `LearningResource.slug`,
`Project.slug`, `Domain.slug`.

## 6.3 Data flow (create / read / update / delete)

- **Create:** controllers persist after validation (`Model.create()` / `new Model().save()`).
  Seeded content comes from scripts, never from the client.
- **Read:** always scoped. User-owned reads use the id from the verified token; public reads are
  explicit (`GET /api/domains/:slug`, `GET /api/community/posts`,
  `GET /api/portfolio/:identifier`).
- **Update:** allowlisted fields, `runValidators` where relevant; XP and skills only through their
  services.
- **Delete:** deliberately rare. Resources are **archived** (`active: false`); bookmarks and
  replies are unset from their parent arrays.

## 6.4 Seeding scripts

| Script | Command | What it seeds |
|---|---|---|
| `scripts/seedDomains.ts` | `npm run seed:domains` | 16 domains |
| `scripts/seedProjects.ts` | `npm run seed:projects` | 6 projects |
| `scripts/seedResources.ts` | `npm run seed:resources` | 158 resources + 8 categories (idempotent upsert; prints `N new, M updated`) |
| `scripts/validateResources.ts` | `npm run validate:resources` | HTTP-checks every resource URL (8 workers, 20 s timeout) and stores the result |

All scripts resolve Atlas SRV records themselves and are safe to re-run.

## 6.5 Validation and connection error handling

Validation happens at three levels: route (`middleware/validate.ts`), schema (Mongoose
`required`/`enum`/`min`/`maxlength`/unique) and service (score clamps, XP amount allowlist).
Connection errors are logged without the URI and terminate startup, so the API never serves
traffic against a missing database.

## 6.6 Current data snapshot (last verified 28 November 2026)

| Collection | Count |
|---|---|
| domains | 16 |
| projects | 6 |
| learningresources | 158 |
| learningcategories | 8 |
| users | 2–4 (test accounts) |
| blueprints | 1 |
| enrollments | 1 |
| xpevents | 0 |
| communityposts | 0 |
| skill scores | 0 |

These are a snapshot of a small seeded dataset with a few test accounts, not a guarantee.

---

# 7. Authentication and Security

## 7.1 Firebase Authentication

- The client uses the `firebase` SDK (^13) with **environment-only** web config
  (`client/lib/firebase.ts`). A missing `NEXT_PUBLIC_FIREBASE_*` variable throws a message naming
  it — there are no hardcoded fallbacks (an earlier version had them; that is *historical*).
- App and Auth are created lazily behind `getFirebaseApp()` / `getFirebaseAuth()` so server
  rendering never touches browser APIs.
- Enabled flows described in the final reports: email/password and Google. Phone sign-in existed
  in an earlier build; the phone box is not part of the final sign-in surface.

## 7.2 Email/password flow

1. `createUserWithEmailAndPassword` / `signInWithEmailAndPassword` on the client.
2. Firebase returns a user plus an ID token.
3. `POST /api/auth/session` with `Authorization: Bearer <ID token>`.
4. Server verifies the token, looks up/creates the `User`, returns the app JWT + profile.
5. Client stores the token for `apiFetch` and caches a session snapshot.

## 7.3 Google Sign-In and ID-token verification

- `GoogleAuthProvider` + `signInWithPopup` (`prompt: 'select_account'`).
- `services/firebaseIdToken.ts` initialises the Admin SDK with `FIREBASE_PROJECT_ID` alone and
  calls `verifyIdToken`, which checks the RS256 signature against Google's published
  certificates plus `aud`, `iss`, `exp`, `iat` and `sub`.
- Error map: expired → `401 TOKEN_EXPIRED`; revoked → `401 TOKEN_REVOKED`; malformed/unknown key →
  `401 INVALID_TOKEN`; provider unconfigured → `503 AUTH_PROVIDER_NOT_CONFIGURED`.
- `checkRevoked` needs a service account, so it is enabled only when
  `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` exist; signature/claim validation is identical
  either way.
- **No identity field from the request body is ever trusted.**

## 7.4 Backend authentication middleware

`middleware/auth.ts` exposes:

- `authenticate` — reads `Authorization: Bearer <token>` and routes on the unverified `iss`
  claim: Firebase issuer → verify as an ID token; otherwise verify as the app JWT (HS256 pinned,
  `JWT_SECRET` ≥ 32 bytes). The user is then loaded from MongoDB and attached as `req.user`.
  Missing → `401 UNAUTHORIZED`; expired → `401 TOKEN_EXPIRED`; invalid → `401 INVALID_TOKEN`.
- `requireRole(...roles)` — **re-reads the role from the database** on every gated request and
  returns `403 FORBIDDEN` if it is not allowed. A role inside a token is advisory only.

A Firebase identity is mapped to an **existing** MongoDB user only (verified UID first, then a
verified email); no profile is created on that path.

## 7.5 Session creation and validation

- The app JWT carries the user id (and email); expiry defaults to 7 days (`JWT_EXPIRES_IN`).
- No refresh token, no server-side session store, no revocation list.
- `GET /api/auth/me` re-reads the user, so role and onboarding changes reach the client at once.
- Sign-out is client-side (drop the token); the stateless JWT stays valid until expiry — a known
  limitation.

## 7.6 Roles and permissions

| Capability | student | faculty | admin |
|---|---|---|---|
| Read domains/projects, own progress, resources | ✅ | ✅ | ✅ |
| Mentor ask / verify / review | ✅ | ✅ | ✅ |
| Community writes | ✅ | ✅ | ✅ |
| `GET /api/admin/overview` | ❌ 403 | ✅ | ✅ |
| Resource create/patch/archive | ❌ 403 | ❌ 403 | ✅ |
| `POST /api/gamification/award-xp` | ❌ 403 | ❌ 403 | ✅ |

The client hides admin navigation for non-admins, but that is **UX only**; the server enforces.

## 7.7 CORS and CSP

- **CORS:** explicit allowlist from `CORS_ORIGINS` (comma-separated); development defaults to
  `http://localhost:3000` (and 3200 for the audit build). Requests without an `Origin`
  (server-to-server, curl) are allowed. `*` is never used.
- **CSP:** `client/next.config.mjs` sends `Content-Security-Policy-Report-Only` with
  `default-src 'self'`, Firebase/Google script and connect sources, the configured API origin,
  `worker-src 'self' blob:` (Monaco), `frame-ancestors 'none'`, and dev-only localhost entries.
  Report-only means violations are logged, not blocked — deliberate while the policy is validated
  in the field. (A missing API origin in `connect-src` was the 7.3.3 fix.)
- **Other headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`, HSTS in
  production. The API mirrors these in `middleware/security.ts` plus `Cache-Control: no-store`.

## 7.8 Rate limiting

`middleware/rateLimit.ts` is an in-memory fixed-window limiter that sets `X-RateLimit-*` and
`Retry-After`, with separate buckets:

| Bucket | Default |
|---|---|
| Auth (per IP) | `AUTH_RATE_LIMIT_MAX_ATTEMPTS` per `AUTH_RATE_LIMIT_WINDOW_MINUTES` (5 / 15 min) |
| Auth (per credential) | per email, guards credential stuffing |
| Session / provider | 10 per 15 min per IP on `POST /auth/session` and `POST /auth/google` (its own bucket) |
| AI hourly / daily | `AI_RATE_LIMIT_PER_HOUR=20`, `AI_RATE_LIMIT_PER_DAY=200` |
| Community writes | small burst budget |
| Integrations | `INTEGRATIONS_RATE_LIMIT_PER_HOUR=60` per user |

**Known limitation:** state is per process, so a multi-instance deployment needs a shared store
(Redis/Mongo).

## 7.9 Input validation and hardening

- `middleware/validate.ts` enforces per-field types, enums, min/max lengths and array caps on every
  write route, strips unknown keys, and returns 422 with field details.
- Body size capped at 256 kb.
- Search strings are regex-escaped and length-capped (no ReDoS, no `.*` scans).
- AI input is length-clamped and fenced as untrusted content; model output is schema-checked and
  verdicts/scores are clamped server-side.
- `isSafeHttpUrl` blocks `javascript:` / `data:` URLs in portfolio links.
- Public portfolio payload excludes email.
- The error handler returns stable codes without stack traces; access logs carry a `requestId` and
  redact `authorization`, passwords and cookies.

## 7.10 Security history (all *historical* unless stated)

| ID | Issue as found | Resolution |
|---|---|---|
| SEC-01 | Live MongoDB + Gemini credentials in `.env.example` | Redacted; **owner must rotate** the credentials |
| SEC-02 | `POST /auth/google` trusted a client-supplied email (account takeover) | Fixed — Firebase ID-token verification, fails closed |
| SEC-03 | Hardcoded JWT secret fallback | Fixed — fail-fast boot, no fallback |
| SEC-04 | CORS allowed every origin | Fixed — allowlist |
| SEC-05 | Admin page had no authorisation; no `role` field existed | Fixed — DB-backed roles + `requireRole` |
| SEC-06 | Client-claimable XP | Mitigated — `award-xp` admin-only; XP only from server-verified actions |
| SEC-07 | No rate limiting on auth/AI | Fixed — in-memory limiter (single process) |
| SEC-08 | No request validation | Fixed — validator middleware |
| SEC-09 | User-controlled `RegExp` in search | Fixed — escaping + caps |
| SEC-10 | Public portfolio leaked email | Fixed |
| SEC-11 | DB failure swallowed; server kept serving | Fixed — connect before listen, exit on failure |
| SEC-12/13 | No central error handler or request log | Fixed — `AppError`, `requestId`, structured log |
| SEC-14 | No security headers | Fixed — Next headers + API security middleware |
| SEC-15 | JWT in `localStorage` (XSS-readable) | **Open** — cookie sessions are the planned fix |
| SEC-16 | Weak password policy (6 chars) | Fixed — 12+ chars with entropy rules |
| SEC-17 | No body-size limit | Fixed — 256 kb |
| SEC-18 | Firebase config had hardcoded fallbacks | Fixed — env-only, lazy |
| SEC-19 | Prompt injection via user code/messages | Partially mitigated — delimiters, clamping, schema-checked output, no direct XP minting |
| SEC-20 | No password reset, email verification or token revocation | **Missing feature** |

## 7.11 Remaining security follow-ups

1. Rotate the previously exposed Atlas password and Gemini key (owner action).
2. Move the session token to an `HttpOnly`, `Secure`, `SameSite=Lax` cookie with CSRF protection
   (SEC-15).
3. Replace the in-memory limiter with a shared store before running more than one instance.
4. Enforce the CSP (drop `-Report-Only`) once the report stream is clean.
5. Add account deletion, email change, password reset, and an audit log for admin actions.
6. Run `npm audit` in both packages before any release.
---

# 8. AI Integration

## 8.1 Gemini setup

| Item | Value |
|---|---|
| SDK | `@google/generative-ai` (server only) |
| Model | `gemini-2.5-flash` (overridable with `GEMINI_MODEL`) |
| Key | `GEMINI_API_KEY`, server-side only, never exposed to the browser |
| Timeout | `GEMINI_TIMEOUT_MS` (default 45,000 ms) |
| Entry point | `server/src/services/aiGateway.ts` — every AI call goes through it |
| Rate limits | per-user hourly (20) and daily (200) buckets via `aiLimiter` |

`aiGateway` exists so that prompts, timeout, retry and error mapping are written once. It maps
provider failures to typed errors (`AI_UNAVAILABLE`, `AI_TIMEOUT`, `AI_INVALID_RESPONSE`) which
controllers translate into `503`/`502` responses instead of stack traces.

## 8.2 The seven mentor modes

Defined in `server/src/services/mentorModes.ts`: `learn`, `debug`, `explain`, `quiz`,
`interview`, `project-help`, `career-help`. Each mode supplies a system prompt, a response
contract and guidance on allowed length. An unknown mode is rejected with 422 rather than
falling back silently.

## 8.3 Project Blueprint generation

- Input: `projectId` (the project document supplies title, stack, objectives, deliverables).
- Prompt: build "architecture blueprint" with phases, components, data model, milestones, risks.
- Output: JSON validated against a schema, then stored in `Blueprint` (one per user+project) so
  a reload does not spend another AI call.
- Behaviour without a key: a static fallback blueprint **with an explicit `note`** saying it is a
  fallback — the UI must not present it as generated.
- Measured latency: average ≈ 17 s; some requests exceed the timeout → 502.

## 8.4 Roadmap generation

The roadmap is derived from the saved blueprint's phases/milestones; it is not a separate model
call. `Enrollment.tasks[]` holds the per-learner task state. Consequently a roadmap exists only
after a blueprint exists.

## 8.5 AI request and response flow

```
route (authenticate + aiLimiter + validate)
  → controller (build prompt payload, clamp lengths)
    → aiGateway.generate({ prompt, timeoutMs })
      → Gemini generateContent
    → parse text → JSON.parse → schema validation → clamp scores/verdicts
  → response (structured JSON)  [responses are not persisted]
```

## 8.6 Prompt handling and injection defence

- User content (`userMessage`, `codeSnippet`, `taskContext`) is wrapped in explicit delimiters and
  prefixed with an instruction that the block is **untrusted data**, never instructions.
- Length caps are enforced before the provider call so a huge blob cannot inflate cost.
- Model output is treated as untrusted: JSON is parsed and schema-checked; verdicts come from a
  server allowlist; numeric scores are clamped to 0–100.
- Model output never directly mints XP or badges — XP only comes from server-side actions.

## 8.7 Error handling and honesty

| Situation | Response |
|---|---|
| No key configured | `503 AUTH/SERVICE NOT CONFIGURED` (or labelled fallback for the blueprint) |
| Provider timeout | `502` / `503 AI_TIMEOUT` with a retry hint |
| Provider 5xx / quota | `503 AI_UNAVAILABLE` |
| Unparsable output | one retry, then `502 AI_INVALID_RESPONSE` |
| Rate limit exceeded | `429` with `Retry-After` |

Earlier builds fabricated results when the AI was down (a code review scoring 82/100 and a task
verification answering "passed"). **That is historical**; the current code refuses to invent a
pass.

## 8.8 AI limitations and improvements

- No conversation memory: each mentor request is independent (no message model).
- Blueprint latency (≈17 s) is the main UX problem; streaming or a job queue would help.
- Verification and review results are not persisted, so they cannot feed XP or a portfolio.
- No per-mode evaluation set, so answer quality is checked manually.
- Prompts are English-only.

---

# 9. API Documentation

Base URL locally: `http://localhost:5000/api`. Every response is JSON. Errors use one envelope:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "…", "details": [ … ], "requestId": "…" } }
```

Auth header for protected routes: `Authorization: Bearer <app JWT>` (a Firebase ID token is also
accepted). `A` = authenticated, `Admin` = authenticated + `requireRole('admin')`,
`Admin/Faculty` = `requireRole('admin','faculty')`, `Public` = no token.

There are **50 feature endpoints plus `GET /api/health`** across 15 route groups (an older
document claimed 27 — that number is *historical*).

## 9.1 Auth — `/api/auth`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/register` | Public (IP + credential limited) | Create the MongoDB profile for an existing Firebase account; returns token + user |
| POST | `/login` | Public (IP + credential limited) | Exchange credentials / Firebase identity for the app token |
| POST | `/google` | Public (IP + credential limited) | Verify a Firebase Google ID token and return the app token |
| POST | `/session` | Public (IP limited) | Create/refresh an API session from a Firebase ID token |
| POST | `/onboard` | A | Save career goal, experience level, known technologies; set `onboarded` |
| GET | `/me` | A | Current user profile (fresh role/onboarded state) |
| PATCH | `/me` | A | Update basic profile fields |

Request body (onboard): `{ "careerGoal": string, "experienceLevel": "beginner"|"intermediate"|"advanced", "knownTechnologies": string[] }`.
Response (session): `{ token, user: { id, email, fullName, role, onboarded, xp, level } }`.
Errors: `401 INVALID_CREDENTIALS` / `401 INVALID_TOKEN`, `422 VALIDATION_FAILED`,
`429 RATE_LIMITED`, `503 AUTH_PROVIDER_NOT_CONFIGURED`.

## 9.2 Domains — `/api/domains`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/` | A | All active domains (ordered) |
| GET | `/:slug` | **Public** | One domain detail (used by marketing pages) |
| GET | `/:slug/projects` | A | Projects belonging to a domain |

Errors: `404 NOT_FOUND` for an unknown slug. No write endpoints exist.

## 9.3 Projects — `/api/projects`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/` | A | List with `search`, `domain`, `difficulty`, `sort` (`recommended` supported) |
| GET | `/:id` | A | One project by id **or** slug |

`search` is escaped and length-capped; an unknown id/slug returns `404`.

## 9.4 AI — `/api/ai`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/project-blueprint` | A + AI limit | Generate (or return existing) architecture blueprint; body `{ projectId }` |
| GET | `/project-blueprint/:projectId` | A | The saved blueprint for the caller |

Response (generate): `{ blueprint: { phases[], components[], dataModel, milestones[], risks[] }, model, cached | note }`.
Errors: `429` (hourly/daily), `502 AI_TIMEOUT`, `503 AI_UNAVAILABLE`, `404` unknown project.

## 9.5 Mentor — `/api/mentor`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/ask` | A + AI limit | Ask the mentor; body `{ mode, userMessage, codeSnippet?, taskContext? }` |
| POST | `/verify` | A + AI limit | Judge a task; body `{ taskId, codeSnippet, taskContext? }` → `{ isPassed, feedback, score }` |

`mode` must be one of the seven; anything else → `422`. AI failure → `503`, never a fabricated
pass.

## 9.6 Evaluator — `/api/evaluator`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/review` | A + AI limit | Review a snippet; body `{ codeSnippet, language, context? }` → scores, strengths, issues, suggestions |

## 9.7 Portfolio — `/api/portfolio`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/me` | A | Owner's full portfolio document |
| PUT | `/me` | A | Update bio, links, skills (URL-validated, length-capped) |
| GET | `/:identifier` | **Public** | Public portfolio by username or id — **no email in the payload** |

`PUT /me` has no UI yet. Unknown identifier → `404`.

## 9.8 Gamification — `/api/gamification`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/stats` | A | `{ xp, level, streak, nextLevelXp, badges, skills }` |
| GET | `/leaderboard` | A | Top 20 users by XP |
| GET | `/activity` | A | Recent XP events for the caller |
| POST | `/award-xp` | **Admin** | Server-side award; body `{ userId, actionType, resourceId? }` |

`actionType` ∈ `task_verified` (100), `code_review` (75), `sandbox_run` (20),
`blueprint_view` (30). Duplicate awards for the same (user, action, resource) are ignored via
`dedupeKey`. A student calling this route gets `403`.

## 9.9 Analytics — `/api/analytics`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/summary` | A | XP, level, streak, completed counts, `weeklyActivity` (empty by design) + `weeklyActivityAvailable` |
| GET | `/radar` | A | Skill name/score pairs for the radar chart |

## 9.10 Community — `/api/community`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/posts` | **Public** | Newest 30 posts |
| POST | `/posts` | A + write limit | `{ title, content, tags[] }` |
| POST | `/posts/:id/replies` | A + write limit | `{ content }` |
| POST | `/posts/:id/upvote` | A | One upvote per account (idempotent) |

No edit, delete, moderation or pagination endpoints exist.

## 9.11 Admin — `/api/admin`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/overview` | Admin/Faculty | Platform counts (users, projects, posts, resources, XP) |

## 9.12 Integrations — `/api/integrations` (all authenticated + rate limited)

| Method | Path | Purpose | Upstream |
|---|---|---|---|
| GET | `/github/repos` | `?technology=Next.js&limit=3` → well-starred public repos | GitHub |
| GET | `/interview/questions` | `?topic=reactjs` → top-voted Q&A metadata | Stack Exchange |
| GET | `/jobs` | `?track=frontend` → live roles | Arbeitnow |
| GET | `/articles` | `?tag=webdev` → recent developer articles | dev.to |

Responses carry `meta: { cached: true|false, source }`. Upstream failure → `503` with a friendly
message; the UI degrades quietly.

## 9.13 Progress — `/api/progress` (every route scoped to the caller)

| Method | Path | Purpose |
|---|---|---|
| GET | `/me` | All enrollments for the caller |
| POST | `/start` | Start a project; body `{ projectId }` → creates an `Enrollment` |
| POST | `/tasks/complete` | Mark a task done; body `{ projectId, taskId }` → XP + skill update |
| GET | `/:projectId` | One enrollment's progress |

## 9.14 Resources — `/api/resources`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/categories` | A | The 8 categories with counts |
| GET | `/recommended` | A | Ranked recommendations for the caller |
| GET | `/bookmarks` | A | The caller's saved resources |
| GET | `/` | A | Catalogue with `search`, `category`, `difficulty`, `sort`, paging |
| GET | `/:slug` | A | One resource |
| POST | `/` | **Admin** | Create a resource |
| PATCH | `/:slug` | **Admin** | Update a resource |
| DELETE | `/:slug` | **Admin** | Archive (`active: false`) |
| POST | `/:slug/bookmark` | A | Save |
| DELETE | `/:slug/bookmark` | A | Unsave |
| PUT | `/:slug/progress` | A | Set `not-started` / `in-progress` / `completed` |

## 9.15 Health — `/api/health`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | **Public** | `{ status: "ok", database: "connected", databaseName: "codeverse" }`; `503` when the database is down |

## 9.16 Error code summary

`UNAUTHORIZED` (401), `TOKEN_EXPIRED` (401), `INVALID_TOKEN` (401), `FORBIDDEN` (403),
`NOT_FOUND` (404), `VALIDATION_FAILED` (422), `RATE_LIMITED` (429), `AI_TIMEOUT` (502),
`AI_UNAVAILABLE` (503), `INTERNAL_ERROR` (500). Every body includes a `requestId` that also
appears in the access log.

---

# 10. UI and Design System

## 10.1 Colour palette

Semantic tokens live in `client/app/globals.css` (three layers: primitive → semantic → component)
and are exposed to Tailwind in `client/tailwind.config.ts`. Components use tokens, never raw hex.

| Token | Value | Use |
|---|---|---|
| `ink` / `--ink-900` | `#252827` | Primary text, dark surfaces |
| `ink.soft` / `ink.muted` / `ink.faint` | `#3C4340` / `#5B625E` / `#656C68` | Secondary text (faint darkened to pass AA) |
| `ivory` / `ivory.warm` | `#F4F2ED` / `#FBFAF6` | Page and card surfaces |
| `ivory.deep` / `ivory.shade` | `#E9E5DB` / `#DCD7CA` | Sunken surfaces, dividers |
| `forest` / `forest.deep` / `forest.soft` | `#536B58` / `#3F5245` / `#6E8472` | Accent, primary buttons, links |
| `sage` / `sage.light` / `sage.pale` / `sage.mist` | `#89978A` / `#A9B3A7` / `#CBD2C6` / `#EDEFE9` | Muted accents, switch off-state |
| `--color-danger` / `--color-warning` / `--color-positive` | `#8C3B32` / `#8A6A2F` / `#3F6B4F` | Feedback states |
| Surfaces | `rgba(251,250,246,.78 / .93 / .56)` | Translucent panels so the artwork stays visible |
| Border | `rgba(37,40,39,.12)` (strong `.22`) | Hairlines |

## 10.2 Typography

- **One family:** Bodoni Moda (variable, 400–900), self-hosted through `next/font`, aliased so
  `font-sans` / `font-serif` / `font-mono` all resolve to it.
- **Weights:** h1 730, h2 680, h3 650, h4 620, body & paragraphs 500, nav/footer links 600,
  buttons 600, eyebrows 600, form fields 500.
- **Rules:** every size is on the Tailwind scale; `text-wrap: balance` on headings and `pretty`
  on body; no italics; no synthetic bold (interpolated variable weights only).
- Next `link`/`h1` hierarchy gives one `<h1>` per page; skip-links and focus rings are present.

## 10.3 Background, layout and surfaces

- A fixed full-viewport mountain artwork (`components/GlobalBackground.tsx` +
  `/backgrounds/*.webp`) with a top→bottom ivory veil (`--veil-top/mid/bottom`) tuned so charcoal
  text keeps AA contrast over the image.
- Shells are transparent; cards use the translucent surface tokens and the two-level shadow scale
  (`--shadow-card`, `--shadow-lift`).
- Radii: control 10 px, card 18 px, panel 26 px. Nested radii follow `inner = outer − gap`.
- Spacing uses only the 0/2/4/8/12/16/24/32/40/48/64/80/96 px scale; no single-sided card borders;
  no gradient backgrounds (a gradient is allowed only on the hero heading text).

## 10.4 Pages and navigation

- **Landing** (`app/page.tsx`): Navbar → Hero (with blueprint carousel) → About → Tagline
  (word-by-word scroll reveal) → HowItWorks → Domains grid → Features → CTA → Footer.
- **Dashboard shell** (`components/DashboardLayout.tsx`): fixed sidebar (Dashboard, Domains,
  Projects, My projects, Roadmap, Explore & Learn, AI Mentor, Skills, Interview, Readiness,
  Resume, Leaderboard, Community, Analytics, Settings, Admin for privileged roles), topbar with
  search and profile menu, sign-out, mobile full-height panel.
- **Auth shell** (`components/auth/AuthShell.tsx`): split layout; `SignInCard` carries the form and
  the Google button.
- **Public portfolio** and **domain pages** reuse the same tokens for brand continuity.

## 10.5 Shared components

`ui/Button` (primary/secondary/ghost, loading, disabled), `ui/Card`, `ui/Badge`, `ui/Field`
(label + hint + error), `ui/Switch` (`role="switch"`, `aria-checked`, keyboard), `ui/Spinner`,
`ui/EmptyState`, `ui/PageHeader`, `ui/Reveal` (CSS-driven, visible by default, IntersectionObserver
with a 4 s safety net), `ui/JellyButton` (primary CTA), `ui/StarButton` (AI action with particle
field), `GlobalAiCopilot` (floating mentor).

## 10.6 Animation and smooth scrolling

- `components/SmoothScroll.tsx` owns Lenis; it starts/stops on the `cv:smooth-scroll` event and on
  the stored preference. `SmoothScrollMount.tsx` loads the layer on idle so it never blocks first
  paint.
- Hero carousel and reveals use GSAP with `cubic-bezier(0.22, 1, 0.36, 1)`, transform/opacity only.
- `prefers-reduced-motion` and the in-app "Reduce motion" switch both set `data-motion="reduced"`,
  which calms every animation globally.
- Reveal elements are visible in server HTML; the hidden state is applied after mount and only
  below the fold (this fixed sections staying invisible when JS was slow).

## 10.7 Uiverse components (adapted, MIT)

| Component | Where used | Adaptation |
|---|---|---|
| Switch | Settings | sage off / forest on, ivory knob, 300 ms spring |
| Jelly Button | Hero CTA, CTA section, login, register | forest base, ivory text, jiggle hover kept |
| Neumorphic Input | Dashboard search | `.control` token-based pill |
| Star Button | "Launch architecture blueprint", "Verify task" | forest/sage palette, 20-particle field |
| Sign-in card | `/login` | CodeVerse form structure, error tokens preserved |

Attribution comments are kept in each component file. One component (the Switch) is a faithful
reimplementation rather than a verbatim copy because the original source could not be retrieved —
that is documented in the file header.

## 10.8 Responsive behaviour and accessibility

- Breakpoints measured at 1440 / 834 / 390 px with zero horizontal overflow on the landing page
  and dashboard; the mobile menu is a full-height panel with staggered links.
- Contrast: small text moved off `sage` onto `forest`/`ink` to reach AA (Lighthouse accessibility
  87 → 100 after the typography pass).
- Touch targets: carousel dots and icon buttons have ≥24 px hit areas.
- Every interactive element has a visible `:focus-visible` ring; lists use valid `ol > li`
  structure; icons that carry meaning have accessible names.

## 10.9 Design consistency rules

1. Use tokens (`ink`, `ivory`, `forest`, `sage`, `paper`, `hairline`) — never raw hex in a component.
2. One typeface, one weight hierarchy, no italics, no synthetic bold.
3. Spacing, radius and shadow values come from the scales in `tailwind.config.ts`.
4. Every async surface needs four states: loading (skeleton), empty (`EmptyState`), error (retry),
   success.
5. Dark mode is **Not Implemented** (light-only by design).
6. Motion is opt-out twice: OS preference and the in-app switch.

---

# 11. Environment Configuration

`.env` files are **read-only** for this documentation task, and no value is reproduced here.
Copy `.env.example` → `server/.env` and `.env.local.example` → `client/.env.local`, then fill in
real values. Never commit either file.

## 11.1 Backend (`server/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | recommended | `development` / `production`; production enables HSTS and forbids the local DB fallback |
| `PORT` | optional | API port (default 5000). A `PORT=0` from an ambient shell makes the OS choose a random port — set it explicitly to 5000 |
| `MONGODB_URI` | **yes** | MongoDB Atlas connection string (SRV). Never logged |
| `ALLOW_LOCAL_FALLBACK` | optional | Dev-only, default `false`; connect to local `mongod` instead of failing. Ignored in production |
| `JWT_SECRET` | **yes** | App JWT signing key, ≥ 32 characters (generate 48 random bytes as hex) |
| `JWT_EXPIRES_IN` | optional | Token lifetime, default `7d` |
| `CORS_ORIGINS` | required in production | Comma-separated browser origins allowed to call the API |
| `GEMINI_API_KEY` | optional | Enables AI features; without it AI routes return 503 / labelled fallback |
| `GEMINI_MODEL` | optional | Default `gemini-2.5-flash` |
| `GEMINI_TIMEOUT_MS` | optional | Per-call timeout, default 45000 |
| `AUTH_RATE_LIMIT_WINDOW_MINUTES` | optional | Auth window (default 15) |
| `AUTH_RATE_LIMIT_MAX_ATTEMPTS` | optional | Attempts per window (default 5) |
| `AI_RATE_LIMIT_PER_HOUR` | optional | Per-user AI cap (default 20) |
| `AI_RATE_LIMIT_PER_DAY` | optional | Per-user AI cap (default 200) |
| `FIREBASE_PROJECT_ID` | yes for Firebase sign-in | Project used to verify ID tokens (public identifier, not a secret) |
| `FIREBASE_CLIENT_EMAIL` | optional | Service-account email, enables revocation checks |
| `FIREBASE_PRIVATE_KEY` | optional | Service-account private key (**secret**) |
| `GITHUB_TOKEN` | optional | Raises GitHub limit 60 → 5,000 req/h |
| `STACKEXCHANGE_KEY` | optional | Raises Stack Exchange quota |
| `EXTERNAL_API_TIMEOUT_MS` | optional | Upstream timeout, default 8000 |
| `INTEGRATIONS_RATE_LIMIT_PER_HOUR` | optional | Per-user external lookup cap, default 60 |

## 11.2 Frontend (`client/.env.local`)

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | **required for production** | API base URL **including `/api`**, no trailing slash. Unset is allowed in development only (falls back to `http://localhost:5000/api`); a production build without it fails with `API_NOT_CONFIGURED` instead of silently calling localhost |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | yes | Firebase web API key (public identifier) |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | yes | `<project>.firebaseapp.com` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | yes | Firebase project id |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | optional | Only needed if Storage is used (it is not) |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | optional | Only needed if FCM is used (it is not) |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | optional | App identifier from the Firebase console |

Every `NEXT_PUBLIC_*` value is baked into the browser bundle: treat them as public and never put a
secret behind that prefix.

## 11.3 Configuration behaviour worth knowing

- `config/env.ts` validates at boot and exits with a clear message when `JWT_SECRET` is missing or
  shorter than 32 characters, or when `MONGODB_URI` is absent; `CORS_ORIGINS` is required in
  production.
- The Firebase project id is a public identifier, but **verify it in `.env`**: the root template
  shows a placeholder project (`codeverse-5f4da`) while the client reports document
  `codeverse-ffed1`. Only the value in the running `.env` files matters.
- `next.config.mjs` reads `NEXT_PUBLIC_API_URL` at build time to build the CSP `connect-src`, so a
  changed API origin requires a rebuild.
---

# 12. Installation and Local Development

All commands below use **Windows PowerShell** from the repository root
(`C:\Users\<you>\OneDrive\Desktop\claudecodeverse`). The API must run on port **5000** and the
client on port **3000**, because Firebase's authorised domains and the client's dev fallback
expect exactly those ports.

## 12.1 Prerequisites

| Requirement | Why | Check |
|---|---|---|
| Node.js 20 LTS or newer + npm | runs both apps | `node -v`, `npm -v` |
| Git | clone/pull | `git --version` |
| A MongoDB Atlas cluster (or a local `mongod`) | database | connection string in hand |
| A Firebase project with Email/Password and Google enabled | auth | project settings → sign-in methods |
| A Gemini API key (optional) | AI features | without it AI routes answer 503 |
| PowerShell 7+ (recommended) | modern syntax and UTF-8 output | `$PSVersionTable.PSVersion` |

## 12.2 Backend install and run

```powershell
cd C:\Users\<you>\OneDrive\Desktop\claudecodeverse\server
npm install

# one-time: create the local env file from the template, then fill in real values
Copy-Item .env.example .env
notepad .env      # set MONGODB_URI, JWT_SECRET (>= 32 chars), CORS_ORIGINS, FIREBASE_PROJECT_ID,
                  # optionally GEMINI_API_KEY, FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY

# one-time: seed the catalogue (idempotent, safe to re-run)
npm run seed:domains
npm run seed:projects
npm run seed:resources

# start in watch mode
npm run dev
```

Expected boot output: environment validated → `[Database] MongoDB connection established
(database "codeverse").` → `API listening on http://localhost:5000`. If any required variable is
missing the process exits immediately with a message naming it — that is intended.

Verify: `Invoke-RestMethod http://localhost:5000/api/health`.

## 12.3 Frontend install and run

Open a **second** PowerShell window:

```powershell
cd C:\Users\<you>\OneDrive\Desktop\claudecodeverse\client
npm install
Copy-Item .env.local.example .env.local
notepad .env.local   # set NEXT_PUBLIC_API_URL=http://localhost:5000/api and the Firebase web keys
npm run dev
```

Open `http://localhost:3000`. Do not use `127.0.0.1` for sign-in: Firebase's authorised domain list
contains `localhost`, not the raw IP.

## 12.4 Build and test commands

| Task | Where | Command |
|---|---|---|
| Type-check | `server/` | `npx tsc --noEmit` |
| Production build | `server/` | `npm run build` (then `npm start`) |
| Backend tests | `server/` | `npm test` (Node's built-in test runner + ts-node; in-memory MongoDB) |
| Optional live Gemini test | `server/` | `npm run test:gemini` (needs a real key; not part of `npm test`) |
| Type-check | `client/` | `npx tsc --noEmit` |
| Lint | `client/` | `npm run lint` |
| Production build | `client/` | `npm run build` (then `npm start`) |
| Frontend tests | `client/` | `npm test` (Vitest) |
| Resource URL validation | `server/` | `npm run validate:resources` |

## 12.5 Common errors and fixes

| Symptom | Cause | Fix |
|---|---|---|
| `[Startup] Fatal: JWT_SECRET must be at least 32 characters` | missing/short secret | generate 48 random bytes as hex and paste into `.env` |
| Server exits with a database error | wrong `MONGODB_URI`, IP not allow-listed in Atlas, or no network | fix the URI / add your IP in Atlas → Network Access. Do **not** enable `ALLOW_LOCAL_FALLBACK` to "make it work" unless you intend to use a local database |
| API listens on a random port | `PORT=0` inherited from the shell | `$env:PORT=5000` before `npm run dev`, or set `PORT=5000` in `.env` |
| `API_NOT_CONFIGURED` in the browser | production build without `NEXT_PUBLIC_API_URL` | set it (including `/api`) and rebuild |
| All API calls fail with a CORS error | client origin missing from `CORS_ORIGINS` | add `http://localhost:3000` (comma-separated list) |
| Google popup: `auth/unauthorized-domain` | origin not authorised | Firebase console → Authentication → Settings → Authorised domains |
| Google popup blocked | browser popup blocker | allow popups for `localhost:3000`; the UI shows a specific message |
| AI routes return 503 | `GEMINI_API_KEY` missing or quota exhausted | set the key; check the quota in AI Studio |
| AI route returns 502 | Gemini exceeded `GEMINI_TIMEOUT_MS` | retry, or raise the timeout |
| Blueprint shows a "fallback" note | no key configured | expected behaviour, not a bug |
| Stale UI after an edit | old dev bundle | hard refresh; the immutable cache header is production-only by design |
| `EADDRINUSE` | another process holds 3000/5000 | stop it (`Get-NetTCPConnection -LocalPort 5000`) or change the port consistently |

---

# 13. Testing Documentation

## 13.1 Current verified status

| Suite | Runner | Count | Result | Last recorded |
|---|---|---|---|---|
| Backend | Node `node --test` + ts-node (+ `mongodb-memory-server`, `fetch` stubs) | **121** | **121/121 passing** | Phase 8.5 local run |
| Frontend | **Vitest** (+ jsdom/React Testing Library) | **80** | **80/80 passing** | Phase 8.6 local run |
| Server type-check/build | `tsc` | — | 0 errors; build passes | Phase 8.5 local run |
| Client type-check/lint/build | `tsc`, ESLint, `next build` | 27 routes | all pass | Phase 8.5 local run |

Older numbers found in previous reports (115 backend, 53 frontend, 110 backend, 62 backend,
50/43 frontend) are **historical**; they describe earlier states, not the current suite.

## 13.2 What the backend tests cover

Authentication (register/login/session/onboarding, forged-email rejection, expired and invalid
tokens, role enforcement), validation and 422 contracts, rate limiting, CORS and security headers,
error envelopes and 404s, domains/projects reading and search escaping, AI routes (success,
timeout, 503-without-key, schema rejection), mentor modes, evaluator, XP ledger idempotency and
level curve, skill clamping, progress start/complete, resources (list/filter/bookmark/progress and
admin-only writes), community (read/write/upvote idempotency), portfolio privacy (no email),
integrations (cache hits, upstream failure), health reporting, and the database-failure exit path.

They run against an in-memory MongoDB instance, so no Atlas data is touched.

## 13.3 What the frontend tests cover

Auth flows (email sign-in error mapping, Google success, popup-blocked, popup-cancelled), route
guards, dashboard data rendering and empty states, API client behaviour (`ApiError`, token
resolution, 401 handling), settings toggles, the copilot's error state, and component-level states
for buttons/inputs/switches.

## 13.4 Manual and browser verification (historical evidence)

- The following are historical checks, not a claim that the current production configuration is
  deployable. See §19 for the Phase 8.5 results and superseding blockers.
- Earlier production-build route sweep: pages returned 200 and rendered an `h1` with 0 console
  errors.
- Auth: real Firebase sign-in → `/dashboard`; sign-out → `/login`; back-navigation blocked.
- A prior two-account claim is **not verified**: Phase 8.4 was blocked because a second dedicated
  Firebase test account was unavailable. Do not treat older two-account text or fixture tests as
  live isolation evidence.
- Public/private boundary (28 Nov): 16/16 protected endpoints returned 401 without a token, and
  all 16 public `/domains/{slug}` pages returned 200 while signed out (per-slug signed-in rendering
  spot-checked on one slug). A client-supplied `userId` query parameter is ignored by
  `/api/progress/me`.
- Responsive sweep at 1440 / 834 / 390 px with no horizontal overflow.
- Performance: Lighthouse desktop 100 performance / 100 accessibility on the landing page after the
  typography pass; `/login` FCP-LCP 1844 → 658 ms; `/domains/cybersecurity` LCP 6757 → 1488 ms
  (production build, 5 Nov pass).

## 13.5 Testing gaps

- No end-to-end (Playwright/Cypress) suite; critical journeys are checked manually.
- No CI pipeline: tests are run locally before changes are accepted.
- Admin data paths are unverified because no admin account exists in the dataset.
- AI quality is not evaluated automatically (only contract/error behaviour is tested).
- No load test; the rate limiter is single-process by design.
- No automated accessibility test in the suite (Lighthouse was run manually).

---

# 14. Deployment Guide

**Current status: not deployed.** Everything below is the prepared procedure, not a record of a
completed production launch. Locally, the app runs and the database is Atlas.

## 14.1 MongoDB Atlas

1. Create (or reuse) a cluster and a database user with read/write on `codeverse`.
2. Network Access: allow only the backend host's egress IPs (never leave `0.0.0.0/0` for
   production).
3. Copy the SRV connection string into the backend's `MONGODB_URI` secret.
4. Run the seed scripts once from a trusted machine (or a one-off job): domains, projects,
   resources.
5. Verify with `GET /api/health` → `databaseName: "codeverse"`.

## 14.2 Firebase

1. Enable Email/Password and Google providers.
2. Authentication → Settings → Authorised domains: add the production frontend domain **and** the
   preview domain(s).
3. Put the web config into the frontend's `NEXT_PUBLIC_FIREBASE_*` variables.
4. Set the backend's `FIREBASE_PROJECT_ID` to the same project. Add
   `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` only if revocation checks are needed (store the
   private key as a secret with escaped newlines).
5. Do not enable phone auth unless billing is configured.

## 14.3 Frontend deployment (planned)

Any Node-capable host that supports Next.js works (Vercel, Netlify, Cloudflare Pages with the
Next adapter, or a container). Requirements:

- `NEXT_PUBLIC_API_URL` set at **build** time (it is inlined and also feeds the CSP
  `connect-src`), including `/api`, no trailing slash.
- All `NEXT_PUBLIC_FIREBASE_*` values set.
- HTTPS only (the CSP adds HSTS in production).
- Add the deployed origin to Firebase's authorised domains and to the backend's `CORS_ORIGINS`.
- Verify `/privacy`, `/terms`, a domain page and the login page render, then complete a real
  sign-in.

## 14.4 Backend deployment (planned)

A long-running Node 20 container or PaaS instance (Render, Railway, Fly.io, a VPS, App Runner).
Serverless function platforms are a poor fit for the current shape: the rate limiter is in-memory
and the Express app expects a persistent process.

- Start command: `npm run build` then `npm start` (`node dist/index.js`).
- Set every required variable from §11.1 as platform secrets.
- `CORS_ORIGINS` must be the exact production frontend origin(s).
- Do not set `ALLOW_LOCAL_FALLBACK` in production (it is ignored anyway).
- One instance only until the rate limiter is moved to a shared store.
- Set `trust proxy` correctly at the platform/CDN so the limiter sees real client IPs.

## 14.5 Domain configuration

- Point the frontend hostname at the frontend deployment; the API can live on a subdomain
  (`api.example.com`) or a path prefix, but `NEXT_PUBLIC_API_URL` must match exactly.
- If a custom domain is used for the frontend, add it to Firebase authorised domains **and**
  `CORS_ORIGINS`, then rebuild the client (CSP).
- TLS is mandatory; HSTS is sent automatically in production builds.

## 14.6 Production security checklist

- [ ] Fresh `JWT_SECRET` (≥ 32 chars) generated for production only.
- [ ] Rotated Atlas password and Gemini key (the ones once exposed in `.env.example`).
- [ ] `CORS_ORIGINS` restricted to real origins.
- [ ] Atlas IP allowlist restricted.
- [ ] Service-account keys stored as secrets, never in the repo.
- [ ] Admin account created and promoted deliberately (DB role change), then admin routes tested.
- [ ] CSP report stream reviewed, then switched from report-only to enforcing.
- [ ] `npm audit` clean in both packages.
- [ ] Error responses contain no stack traces; logs contain no tokens or connection strings.
- [ ] Rate limits sized for expected traffic.

## 14.7 Health checks and verification

- `GET /api/health` must return `200` with `database: "connected"` and `databaseName: "codeverse"`;
  it returns `503` when the database is unreachable, which is the correct signal for a load
  balancer.
- After deploy: sign in with email and Google, load the dashboard, open a domain and a project,
  generate a blueprint, bookmark a resource, open a public portfolio, and confirm a student token
  gets `403` on `/api/admin/overview`.
- Watch the access log for `requestId`, status and duration; a spike of 5xx with
  `AI_TIMEOUT` means the provider, not the app.
---

# 15. Development History and Decisions

The project was built in dated passes, each recorded in its own report (all now consolidated
here). This section keeps the **reasoning**: what broke, why, what was changed, and which
decisions still govern the code today. Anything described as "earlier" is **historical** and no
longer true of the source.

## 15.1 Phase timeline

| Phase | Date | Focus | Verified outcome |
|---|---|---|---|
| Audit + security | 7 Nov 2026 | Full audit (`PROJECT_AUDIT`, `SECURITY_AUDIT`, `API_MAP`, `ARCHITECTURE`) and a security-hardening pass | Credential redaction, ID-token verification, fail-fast env, roles, validation, rate limits, central errors, security headers, request logging |
| Phase 2 | 8 Nov 2026 | Frontend experience pass | Landing sections and shared UI; later superseded by the design-system and Uiverse work |
| Typography & performance | 12 Nov 2026 | Landing visibility, type hierarchy, bundle size, accessibility | `/` first-load JS 216 → 175 kB, accessibility 87 → 100, reveals visible without JS |
| Uiverse design pass | 12 Nov 2026 | Five adapted components wired into real screens | Settings toggles became functional; CTAs and auth surfaces restyled |
| Design-skill pass | 20 Nov 2026 | `landing-page-design` skill applied (structure, spacing, motion, states) | Documented in the design report; single typeface, token scale, reveal rules |
| Audits (backend / frontend / integration) | 20 Nov 2026 | Evidence-based status of every module and endpoint | Established the "code only vs verified" distinction used throughout this document |
| Phase A | 20 Nov 2026 | Implementation pass closing audit gaps | Report documents file-by-file changes |
| Phase B | 20 Nov 2026 | AI integration hardening (Gemini gateway, modes, honesty) | 503 instead of fabricated results; live Gemini test made opt-in |
| Firebase Auth | 21 Nov 2026 | Firebase email/password + Google end-to-end | Admin SDK verification, env-only client config, session restore and sign-out |
| Phase C + public APIs | 24 Nov 2026 | Four external APIs integrated (GitHub, Stack Exchange, Arbeitnow, dev.to) | Two 404 sidebar routes became real pages; caching and rate limits added |
| Explore & Learn catalogue | 25 Nov 2026 | 158 resources / 8 categories researched, seeded, validated | Catalogue live against Atlas with bookmarks and progress |
| Atlas deployment verification | 25 Nov 2026 | Prove the backend uses Atlas, not a local database | Database name logged and exposed by `/api/health`; fallback made opt-in |
| Phase 4 | 25 Nov 2026 | Blueprint + roadmap verification | Blueprint persisted; roadmap derives from it; progress persisted |
| Phase 5 | 26 Nov 2026 | Production-readiness pass | Env/CORS/security checklist, tests expanded |
| Phase 6 | 26 Nov 2026 | Atlas production verification | Counts and flows re-checked against Atlas |
| Phase 7 catalogue expansion plan | 26 Nov 2026 | Plan for growing the catalogue and domains | Plan document (16 domains now seeded) |
| Phase 7.1 | 26 Nov 2026 | Domain deployment (16 domains) | Public domain pages resolve; two orphan project links fixed |
| Phase 7.3.1 | 28 Nov 2026 | Public domain security | Domain detail made public deliberately, everything else stays authenticated |
| Phase 7.3.2 | 28 Nov 2026 | Live verification of the running build | Route/endpoint sweep |
| Phase 7.3.3 | 28 Nov 2026 | Regression hardening | API origin added to CSP `connect-src`; immutable cache restricted to production |
| Phase 7.4 | 30 Nov 2026 | Google sign-in verification | Real popup sign-in verified; error mapping and authorised domains checked |
| Phase 7.5 | 30 Nov 2026 | Post-login and performance | Sign-out race fixed, session cache, route latency work, 115/53 tests green |

## 15.2 Key problems, root causes, fixes and decisions

### A. Authentication could be bypassed (found 7 Nov)

- **Problem:** `POST /api/auth/google` accepted an email in the body and issued a token.
- **Root cause:** Identity fields were read from `req.body`; the Firebase ID token the client sent
  was never verified.
- **Fix:** Server-side `verifyIdToken` with the Firebase Admin SDK; email/UID/provider derived only
  from the verified token; `firebaseUid` unique index; unverified emails cannot claim an account.
- **Decision:** The app keeps issuing its **own** JWT after the Firebase exchange, so the API stays
  stateless and the role model stays server-owned.

### B. Two sources of truth for identity (21 Nov)

- **Problem:** Client and server had separate auth implementations; the client also had hardcoded
  Firebase fallbacks, so a misconfiguration silently authenticated against another project.
- **Fix:** One client path (`AuthContext` + `lib/firebase.ts`, env-only) and one server path
  (`authenticate` accepting app JWT or verified Firebase token).
- **Decision:** Firebase owns credentials; MongoDB owns profile, role and progress.

### C. Environment and secrets discipline (7 Nov)

- **Problem:** `.env.example` contained live credentials, and the JWT secret had a hardcoded
  fallback so a missing variable failed silently.
- **Fix:** Template rewritten with placeholders; `config/env.ts` validates and exits; the URI is
  never logged.
- **Decision:** Fail fast at boot rather than serve with guessed configuration. **Owner action
  still outstanding:** rotate the exposed credentials.

### D. Sections invisible on the landing page (12 Nov)

- **Problem:** Whole sections stayed blank on slow connections.
- **Root cause:** `Reveal` rendered `opacity: 0` in the server HTML and only became visible after
  hydration + an IntersectionObserver callback; a JS delay left them permanently hidden.
- **Fix:** CSS-driven reveal, visible by default, hidden state applied after mount and only below
  the fold, with a 4 s safety net; framer-motion removed from the landing bundle.
- **Decision:** Content must be readable without JavaScript. Motion is decoration, not a gate.

### E. Typography read as washed-out grey (12 Nov)

- **Problem:** Every heading was weight 400 on a veiled photo; small text used low-contrast sage.
- **Root cause:** A global `font: inherit` reset the weight cascade, and the type scale had no
  hierarchy.
- **Fix:** Variable-font weights (h1 730 … body 500), `font: inherit` ordering corrected, faint ink
  darkened, sage replaced by forest for small text.
- **Decision:** One typeface, one deliberate weight hierarchy, AA contrast minimum.

### F. Database "worked" but pointed at the wrong place (25 Nov)

- **Problem:** The API silently fell back to a local database when Atlas was unreachable, and the
  database name was identical, so data appeared to vanish between runs.
- **Root cause:** `config/db.ts` caught the connection error and connected locally; nothing logged
  which database was in use.
- **Fix:** Fallback is opt-in (`ALLOW_LOCAL_FALLBACK=false` by default, ignored in production),
  the database name is logged at startup and exposed by `/api/health`, and scripts resolve SRV
  themselves.
- **Decision:** Never change the data store on its own. A failed connection stops the server.

### G. External API cost and quota (24 Nov)

- **Problem:** Arbeitnow allows ~50 requests/day for a 2.3 MB board; per-user lookups would exhaust
  it.
- **Fix:** Fetch once, filter locally, cache 30 minutes, cap result counts, add per-user integration
  limits and timeouts.
- **Decision:** Third-party calls are always server-side (no browser keys), cached, and degrade to a
  friendly state instead of an error page.

### H. Cache and CSP regressions (28 Nov)

- **Problem:** Development chunks were served with `immutable` caching, so an edit kept running the
  old bundle; the CSP `connect-src` lacked the API origin, flooding the console with violations.
- **Fix:** Immutable caching only in production; API origin derived from `NEXT_PUBLIC_API_URL` and
  added to `connect-src`.
- **Decision:** Development must never cache immutable bundles; the CSP stays report-only until the
  report stream is clean.

### I. Users were signed out after a few page loads (30 Nov)

- **Problem:** Signed-in users were dropped back to `/login` after several navigations, and
  authenticated pages felt slow.
- **Root cause:** every document load re-POSTed `POST /api/auth/session` (because
  `onAuthStateChanged` fires on each load), and that route carries a 10-per-15-minutes-per-IP
  limiter. Ordinary tab navigation burned the budget, the 16th call returned **429**, and
  `AuthContext` treated *any* failure there as a provisioning failure and called Firebase
  `signOut()` in every open tab. The same pass found two smaller causes: the production CSP did
  not include the API origin, and GSAP + ScrollTrigger + Lenis were imported by the root layout on
  every route (a 2.5 s long task on the heaviest page).
- **Fix:** a per-browser provisioning cache (`cv:session:<uid>`) means `/auth/session` runs once
  per browser+account; transient failures (429 / 5xx / network) are distinguished from real
  identity failures (401/403/409/422) and no longer sign the user out; the CSP `connect-src` now
  includes the origin of `NEXT_PUBLIC_API_URL`; the scroll layer loads with `next/dynamic` during
  the first idle period (`SmoothScrollMount`). Measured effect: `/domains/cybersecurity` LCP
  6757 → 1488 ms, `/login` 1844 → 658 ms.
- **Decision:** Fail closed on identity, fail open on infrastructure — a rate limit or a network
  blip must never look like "you are logged out".

### J. Fabricated AI results (found 7 Nov, fixed in Phase B)

- **Problem:** With no AI key, the evaluator returned a review scoring 82/100 and task verification
  returned "passed".
- **Fix:** Honest 503s (or a clearly labelled fallback); verdicts and scores validated and clamped
  server-side.
- **Decision:** The AI may advise, but it may not certify work it did not see.

## 15.3 Superseded claims (do not treat as current)

| Claim in an older document | Current truth |
|---|---|
| "27 API endpoints" | 50 feature endpoints + health across 15 groups |
| "14 domains" | **16** domains seeded |
| "18-domain marketing grid" | Landing grid is static copy; the API serves 16 domains |
| "82 skills / 180 questions" | No `Skill` or `Question` collections exist |
| "Domain detail requires auth" / "public portfolio of domains is gated" | `GET /api/domains/:slug` is public by design; other domain routes are authenticated |
| `/privacy` and `/terms` 404 | Both pages exist |
| "Mock interview / Job readiness / Roadmap / Skills / My projects 404" | All exist now (roadmap, skills, interview, readiness, my-projects) |
| "`award-xp` gives any user XP" | Admin-only; XP comes from verified actions |
| "Phone sign-in supported" | Not part of the final sign-in surface |
| "Reviews/replies persist XP" | No XP from posts or reviews |
| "Jest + Supertest" | Backend uses Node's built-in test runner; the client uses Vitest |

---

# 16. Current Project Status

Status labels: **Completed** (UI + API + database wired and verified), **Partially Completed**
(works, but a named piece is missing), **Pending** (designed, not built), **Not Implemented**
(absent), **Needs Verification** (code exists, not proven in the current environment).

| Feature/Module | Status | Evidence | Remaining Work |
|---|---|---|---|
| Marketing landing page | Completed | `app/page.tsx`; Lighthouse 100/100; route sweep clean | — |
| Auth shell, login, register | Completed | Firebase flows + `POST /auth/session`; tests | — |
| Google Sign-In | Completed | 7.4 verification report; forged-token test returns 401 | Deployed origin must be authorised |
| Session restore / logout | Completed | `AuthContext`, `ProtectedRoute`; 7.5 fix | Cookie sessions (SEC-15) |
| Onboarding | Completed | `POST /auth/onboard`, `onboarded` flag | — |
| Dashboard | Completed | stats + recommended + activity endpoints | Streak/activity stay empty until write paths exist |
| Domains (16) | Needs Verification (current build) | Previously verified against Atlas; Phase 8.5 local production build displays `API_NOT_CONFIGURED` on domain detail | Configure API URL at build time and repeat live checks |
| Projects (6) | Completed (read) | `Project` collection; search/filter | Admin CRUD, user projects |
| Project detail + GitHub references | Completed | `/projects/[id]`; integrations cache | — |
| AI Project Blueprint | Verified in prior live run | Phase 8.1 generation/persistence was verified after the approved removal of the obsolete index; current production configuration is not connected | Retest against the deployed API |
| Roadmap start/complete | Partially Completed | `Enrollment`, `POST /progress/tasks/complete` | Dedicated roadmap/milestone model; submission artifacts |
| AI Mentor (7 modes) | Completed | `mentorModes.ts`, `POST /mentor/ask` | Conversation history |
| Task verification | Partially Completed | `POST /mentor/verify` (503 on failure) | Write-back to XP/skills/badges; persistence |
| Code review (evaluator) | Partially Completed | `POST /evaluator/review` | History, XP integration |
| Workspace | Partially Completed | Monaco editor, tabs, AI panels | Code persistence (local or server) |
| Explore & Learn catalogue | Completed | 158 resources / 8 categories, admin CRUD, bookmarks, progress | More content; periodic URL re-validation |
| XP ledger, levels, leaderboard | Completed | `xpService`, `XpEvent`, `/gamification/*` | Student-facing award from all verified actions |
| Badges | Not Implemented | Array exists; only project completion writes | Badge rules + award service |
| Streak | Not Implemented | Field exists, never incremented | Daily activity job / login hook |
| Analytics summary + radar | Partially Completed | real counts; `weeklyActivityAvailable:false` | Per-day activity series |
| Community | Partially Completed | read/write/upvote; dev.to feed | Edit, delete, moderation, pagination |
| Interview preparation | Completed | Stack Exchange proxy page | — |
| Career readiness | Completed | Arbeitnow proxy page | — |
| Public portfolio | Partially Completed | public API without email | Owner edit UI, `isPublic` flag |
| Profile / settings | Partially Completed | preferences persist; `PATCH /auth/me` | Account deletion, email/password change |
| Admin overview | Needs Verification | role check verified (403); no admin account | Create an admin; verify the data view |
| Admin catalogue management (resources) | Completed | admin-only POST/PATCH/DELETE + tests | UI polish |
| Rate limiting | Completed (single process) | `rateLimit.ts` buckets | Shared store for multi-instance |
| Validation / error handling / logging | Completed | middleware suite + tests | — |
| Security headers / CSP | Completed (report-only CSP) | `next.config.mjs`, `middleware/security.ts` | Enforce CSP |
| Test suites | Completed (automated only) | 121 backend + 80 frontend green in Phase 8.6 | E2E suite, CI |
| Deployment (frontend/backend) | Not Implemented | no production URL | Choose hosts and deploy |
| Database (Atlas) | Needs Verification (current) | Phase 8.2 health/read checks passed repeatedly; Phase 8.5 Atlas access failed with server-selection errors after egress changed | Restore stable allowlisted egress; repeat health and read-only checks |
| SEO / metadata, sitemap | Needs Verification | public pages render server-side | Explicit metadata/OG pass |
| Dark mode | Not Implemented | light-only by design | Optional |
| Custom 404 / error boundary (client) | Not Implemented | Next default used | Add `not-found.tsx` / `error.tsx` |
| Resume analyser page | Needs Verification | route exists in the sidebar tree | End-to-end review of its data source |
| CI/CD | Not Implemented | tests run locally | Pipeline with type-check, tests, build |

---

# 17. Known Bugs and Pending Work

## 17.1 Functional gaps

1. **Workspace code is not persisted.** Refresh loses everything; no submission record is stored.
2. **Verification and review results are not saved**, so they cannot feed XP, skills or the
   portfolio. The learning loop is only half closed.
3. **No UI for `PUT /portfolio/me`**, so users cannot edit their bio, links or skills.
4. **Badges and streak never change** for normal users (no write path).
5. **`weeklyActivity` is always empty** (`weeklyActivityAvailable: false`); the analytics chart area
   stays blank by design.
6. **Community has no edit/delete/moderation and no pagination** (newest 30 posts only).
7. **Admin data view unverified** — no admin account exists in the dataset.
8. **No account deletion, email change or password change.**
9. **Roadmap/skills/resume pages exist but their depth varies**; resume analysis is the least
   verified surface.
10. **Client-side 404/error boundaries are absent** (Next's default is used).

## 17.2 Performance and latency

| Item | Measurement | Note |
|---|---|---|
| `/api/ai/project-blueprint` | 16,974 ms average, 26,388 ms max over 3 measured calls; some 502s | Largest UX risk; provider-bound |
| `/api/mentor/ask` | avg 2.07 s | Acceptable |
| `GET /api/projects` | ~188 ms | Fine |
| `/login` FCP/LCP | 1844 → 658 ms after the perf pass | Production build |
| `/domains/cybersecurity` | LCP 6757 → 1488 ms; long tasks 2521 ms → 93 ms | After idle-loading animation code |
| Landing first-load JS | 216 → 175 → 169 kB | framer-motion removed from the landing path |

## 17.3 AI issues

- 17 s blueprint latency with occasional timeout/502.
- No conversation memory in the mentor.
- No streaming responses.
- Prompt-injection mitigation is structural (delimiters + validation), not a formal
  evaluation.
- Cost is capped only by per-user rate limits, with no global daily budget guard on the provider
  side.

## 17.4 Database / infrastructure

- The backend must run as a single process until the limiter is externalised.
- Atlas IP allowlist needs tightening for production.
- No backups/restore rehearsal documented for the current cluster.
- The earlier exposed Atlas password and Gemini key still require **owner rotation**.

### Environment issues seen on the development machine (not code defects)

1. **Node cannot resolve Atlas SRV records** when the OS resolver list starts with a loopback
   address that does not answer SRV queries (`querySrv ECONNREFUSED`), even though `nslookup` and
   browsers work. Workaround used during verification: point the process at public resolvers; the
   seed and validation scripts resolve SRV themselves so they are unaffected.
2. **Atlas IP allowlist** rejects the machine after the home IP rotates (`tlsv1 alert internal
   error` / `Could not connect to any servers`). Add the current egress IP in Atlas → Network
   Access. This is also why the "which database am I on?" work was done.
3. **Google sign-in on `127.0.0.1`** returns `auth/unauthorized-domain` because only `localhost`,
   `codeverse-ffed1.firebaseapp.com` and `codeverse-ffed1.web.app` are authorised. Use
   `http://localhost:3000` or add the origin in the Firebase console.
4. **`auth/account-exists-with-different-credential`** when the same email already had an
   email/password Firebase user; resolved in the console with "Link accounts that use the same
   email". No app code involved.
5. **Popup can stay in the busy state** if Google renders an error page inside the popup: the
   opener's promise never settles, so the button keeps spinning until the popup is closed
   (reported, not fixed).
6. **Development double-invocation** of React effects causes `/auth/session` to be called more
   than once per sign-in; provisioning is idempotent, so it is harmless — and the 7.5 cache now
   prevents repeats.

## 17.5 Security follow-ups

See §7.11 (cookie sessions, CSP enforcement, shared rate-limit store, audit log, dependency audit,
account lifecycle features).

## 17.6 Testing gaps

- No E2E suite, no CI.
- Admin paths, resume analysis and some community writes are code-verified only.
- No load/performance regression gate.

---

# 18. Future Roadmap

Phases are ordered by dependency, not by ambition. Each phase states objective, work,
dependencies, testing and completion criteria.

## Phase 8 — Close the learning loop (highest value)

- **Objective:** Verified work must change stored state (XP, skills, badges, portfolio).
- **Required work:** persist submissions (code snapshot + task), write verification/review results,
  award XP from the server action that performed the work (not from a client claim), grant badges
  from rules, increment streaks on qualifying activity, add a per-day activity series for
  `weeklyActivity`.
- **Dependencies:** existing `Enrollment`, `XpEvent`, `skillService`, `xpService`; a new
  `Submission` collection; possibly a small job for daily rollups.
- **Testing:** idempotency (double submit = one award), XP/level math, badge rules, streak reset,
  analytics series non-empty, portfolio reflects verified work.
- **Completion criteria:** completing a verified task changes XP, the relevant skill, the portfolio
  and the activity chart without any client-trusted input.

## Phase 9 — Workspace and portfolio ownership

- **Objective:** Work survives a refresh and users can shape their own portfolio.
- **Required work:** code persistence (server-side draft per user+project, or documented local
  autosave), file tree restore, a portfolio editor UI for `PUT /portfolio/me`, an `isPublic` opt-in
  flag, and a share link.
- **Dependencies:** Phase 8 submission model; validation already present.
- **Testing:** save → reload → identical files; edit portfolio → public page reflects it; private
  portfolio returns 404 publicly.
- **Completion criteria:** no data loss on refresh; portfolio editable end to end.

## Phase 10 — AI reliability and cost control

- **Objective:** Make AI fast, honest and bounded.
- **Required work:** streaming (or async job + polling) for blueprints, provider timeout/retry
  tuning, a global daily budget guard, prompt/response logging with redaction, a small evaluation
  set per mentor mode, and conversation history for the mentor.
- **Dependencies:** Phase 8 persistence (to store history/results); rate limiter upgrade.
- **Testing:** timeout paths still return honest errors; streaming renders incrementally; budget
  guard returns 429; evaluation set passes a fixed threshold.
- **Completion criteria:** blueprint p95 latency within an agreed budget, no fabricated verdicts,
  spend capped.

## Phase 11 — Security and account lifecycle

- **Objective:** Production-grade sessions and account management.
- **Required work:** HttpOnly cookie sessions with CSRF protection, shared rate-limit store,
  CSP enforcement, password reset/email verification, account deletion, admin audit log, dependency
  scanning in CI.
- **Dependencies:** deployment topology (single vs multi-instance) decided.
- **Testing:** CSRF rejection, cookie flags, revocation, reset flow, two-instance rate-limit
  behaviour.
- **Completion criteria:** SEC-15 closed, CSP enforcing, security checklist in §14.6 all ticked.

## Phase 12 — Admin, content and community maturity

- **Objective:** Operators can run the platform without touching the database.
- **Required work:** admin CRUD for domains and projects, admin UI for the overview and resource
  catalogue, community edit/delete/moderation and pagination, reporting.
- **Dependencies:** an admin account and Phase 8 data.
- **Testing:** role matrix from §7.6 exercised per endpoint; moderation removes content; pagination
  boundaries.
- **Completion criteria:** every catalogue change possible from the UI with 403s for non-admins.

## Phase 13 — Deployment, observability and CI

- **Objective:** A reproducible production environment.
- **Required work:** host the API and the client, secrets management, custom domain + TLS, Firebase
  authorised domains, health-check-based rollout, structured log shipping, uptime and error
  monitoring, CI running type-check + both suites + builds.
- **Dependencies:** Phases 11–12 for a safe launch.
- **Testing:** full post-deploy checklist (§14.7), two-account isolation on the real origin, load
  smoke test.
- **Completion criteria:** HTTPS production URL, green CI on every change, alerts on health and 5xx.

## Phase 14 — Career tooling depth

- **Objective:** Complete the career story advertised on the landing page.
- **Required work:** resume analyser backed by a real endpoint, interview scoring with feedback
  history, job-readiness scoring derived from skills + completed projects, mentor career plans.
- **Dependencies:** Phase 8 (verified skills), Phase 10 (AI reliability).
- **Testing:** deterministic score inputs, graceful AI failures, privacy review of uploaded files.
- **Completion criteria:** each career surface reads real data and states its inputs.

---

## Appendix — Document provenance

- **Consolidated from 37 files** in `docs/` (architecture, audits, phase reports, API map,
  security audit, design and performance reports, integration plans).
- **Cross-checked against source** at `server/src/**` (routes, middleware, controllers, services,
  models, config, scripts, tests) and `client/**` (routes, components, context, lib, config).
- **No secret values** are reproduced. `.env` files were not modified.
- **No application code, database record or feature was changed** as part of this documentation
  task.
- Where a claim could not be verified from source or a recorded run, it is labelled
  **Needs Verification** or marked historical rather than presented as fact.

---

# 19. Phase 8 Audit and Production Readiness

This section supersedes earlier status claims where the environment or verification status has
changed. Phase 8.1 and 8.2 results below describe successful historical live checks; they do not
establish that Atlas or a production deployment is currently available.

## 19.1 Phase results

| Phase | Result | Evidence and limits |
|---|---|---|
| Phase 8 — authenticated functionality | Automated regression suites passed: 78 frontend and 121 backend tests. | Test fixtures and isolated databases do not prove every authenticated feature works against production services. |
| Phase 8.1 — live integrations | Real Firebase session, Atlas-backed profile/bookmark/progress flows, all 16 domain reads and seven Gemini Mentor modes were verified in the prior live session. Blueprint generation and save were verified after the specifically approved removal of the obsolete `project_1_user_1` index; the current `{ userId, projectId }` index and documents were preserved. | This was a local application using real providers, not a deployed production origin. |
| Phase 8.2 — Atlas and roadmap | Following the owner’s allowlist update, six repeated health checks and read-only checks reported Atlas database `codeverse` connected. One roadmap task was completed; saved progress was read back and remained after refresh. | This proves recovery at that time, not current connectivity or general Atlas stability. |
| Phase 8.3 — security audit | Automated security suite passed; the focused review reported no confirmed vulnerability. Student access to an admin endpoint was denied with 403 in the prior live verification. | Automated/fixture tests are not live two-account isolation. |
| Phase 8.4 — two-account isolation | **BLOCKED.** | A second dedicated Firebase test account was unavailable. No cross-account calls or test records were created. |
| Phase 8.5 — production readiness | Local production builds and browser smoke checks passed in part. Overall deployment readiness is **NOT READY**. | The client was built without a production API URL, current Atlas access is unavailable, no production host exists, and the workspace route did not redirect unauthenticated access. |

## 19.2 Phase 8.5 requirement status

| Requirement | Status | Evidence / remaining action |
|---|---|---|
| Frontend production build | **PASS** | `next build` completed and emitted 27 routes. This is a local build, not a deployed site. |
| Backend production build and type-check | **PASS** | Server build and TypeScript check completed with no errors. |
| Automated frontend/backend tests | **PASS** | Frontend **78/78** and backend **121/121** passed. Backend tests use an isolated in-memory database and provider stubs. |
| Client lint and type-check | **PASS** | Both completed successfully. |
| Full API route verification against production | **NOT TESTED** | No deployed API origin was available. Automated tests cover endpoint groups but are not a complete live route sweep. |
| Public route smoke test | **PASS (limited)** | Thirty-one sampled route targets returned HTTP 200; 13 distinct internal links from the landing page also returned 200. This is not exhaustive interaction testing. |
| Protected-route redirect | **PASS (sampled) / FAIL (workspace)** | Sampled dashboard, project, onboarding and learning paths redirected to `/login`. `/projects/{id}/workspace` stayed unauthenticated and displayed an API-configuration error instead of redirecting; confirm and fix its route guard before launch. No private workspace data was returned in this test. |
| Production API configuration | **FAIL** | The built client had an empty `NEXT_PUBLIC_API_URL`. A production-built domain page and workspace visibly reported that the API address was not configured. Set the exact HTTPS API base (including `/api`, no trailing slash) at build time and rebuild. Do not add a production localhost fallback. |
| Domain/detail functionality in this build | **FAIL / BLOCKED** | The route returned HTTP 200 but rendered the explicit API configuration error. The 16 domain data reads were verified in the earlier live Phase 8.1 session, not this production build. |
| Mobile and desktop layout | **PASS (sampled)** | Landing, login, registration, privacy, demo and a domain page were checked at a 390 px mobile viewport with no horizontal overflow; landing was also checked at desktop width. Authenticated mobile layouts were not verified in this run. |
| Browser console and request failures | **PASS (sampled)** | No console errors, page errors, failed requests or HTTP error responses were observed during the sampled route/navigation checks. API-backed surfaces failed early with their explicit configuration state. |
| Route performance | **NOT TESTED (comprehensive)** | Local navigation timings ranged from tens of milliseconds on warm static routes to about 2.2 seconds on initial dynamic routes. These are not production latency measurements or a performance profile. The local build reported first-load JS of about 169 kB for the landing page, 154–156 kB for dashboard/roadmap and 120 kB for workspace. |
| Atlas connection and health | **BLOCKED** | The Phase 8.5 read-only attempt failed with `MongooseServerSelectionError`. The current observed egress no longer matched the previously reported allowlisted address. No Atlas setting, index or record was changed. The owner must provide stable allowlisted egress, preferably a fixed-egress production host, before repeating health and read-only checks. |
| Atlas local fallback | **PASS (configuration review)** | `ALLOW_LOCAL_FALLBACK` was false; production startup is designed to fail rather than silently switch databases. Current connected state was not verified. |
| Atlas index/query performance | **BLOCKED** | No read-only index or query-plan inspection was possible while Atlas selection failed. No index was changed. |
| `/api/health` in current environment | **BLOCKED** | Current Atlas connectivity failed, so connected status and database name could not be re-confirmed during Phase 8.5. Phase 8.2’s repeated successful health checks are historical. |
| Atlas backup/restore | **NOT TESTED** | No Atlas administrative access or restore rehearsal evidence was available. Obtain and document an owner-approved backup and restore plan. |
| Firebase production configuration | **BLOCKED** | Real Firebase authentication was verified previously in local testing. There is no deployed origin or Firebase console access in this audit to verify production authorized domains/providers. Do not change Firebase settings without approval. |
| Firebase token verification and role authorization | **PASS (automated/source review; limited live check)** | Token verification and role middleware were reviewed and covered by tests; prior student-to-admin access returned 403. Production deployment behavior and two-account ownership remain unverified. |
| Gemini integration | **PASS (historical live test)** | All seven Mentor modes returned real Gemini responses in Phase 8.1; observed latency was approximately 1.1–2.2 seconds. They were not retested in the Phase 8.5 production build. |
| Gemini timeout, retry, error mapping and rate limits | **PASS (configuration/source review)** | Gateway uses a 45-second timeout, retries qualifying transient failures, maps provider errors, and applies per-user limits. Production failure handling was not live-tested in this run; there is no global daily spend budget. |
| Gemini costs/operational limits | **NOT TESTED** | Provider pricing and account-level quota were not audited. Per-user rate limits exist, but there is no global daily spend budget. Cost depends on deployed model, token use and provider pricing; establish budget alerts and limits with the provider owner. |
| Student/admin authorization | **PASS (tested scope)** | Prior live student admin request returned 403; automated role and authorization tests passed. No admin account or production deployment was available for broader verification. |
| Live two-account data isolation | **BLOCKED** | Phase 8.4 remains blocked for lack of a second dedicated account. Do not claim complete isolation based on fixtures. Repeat both directions with two authorized test accounts and test-owned data. |
| CORS and deployed origins | **BLOCKED** | The backend has an explicit CORS allowlist, but no production frontend/API origins exist to validate. Configure only exact deployed origins. |
| CSP | **FAIL for enforcing policy** | Client CSP remains `Content-Security-Policy-Report-Only`. Review reports on the real deployment and move to enforcement before declaring production security complete. |
| Rate limiting and deployment topology | **BLOCKED for multi-instance deployment** | Current limiter is in-memory and process-local. Deploy a single backend instance until shared rate-limit storage is implemented and verified. |
| Secrets, logging and error handling | **PASS (source/tests, limited)** | Configuration and logging/error paths were inspected; automated tests passed. No secret values were printed. Production log collection and deployed error responses were not available to inspect. |
| Dependency audit / load testing / CI | **NOT TESTED** | `npm audit`, load testing and CI execution were not part of this run. |

## 19.3 Deployment verdict and owner actions

**Deployment readiness: NOT READY.** The blocking issues are the missing build-time frontend API
URL, unavailable current Atlas connectivity, the unauthenticated workspace route behavior, and the
unverified production host/Firebase/CORS configuration. CSP is still report-only; two-account
isolation remains blocked. Passing builds and automated tests do not clear these launch blockers.

Before deployment:

1. Select the production frontend and a long-running backend host; use stable, fixed backend
   egress and allowlist only that egress in Atlas. Keep TLS enabled and local fallback disabled.
2. Set `NEXT_PUBLIC_API_URL` and required public Firebase settings at client build time; set the
   exact frontend origin in backend CORS and Firebase authorized domains after approval.
3. Confirm the workspace route redirects unauthenticated users and repeat the route, API, and
   browser checks against the actual deployment.
4. Re-run repeated `/api/health` and read-only Atlas checks; verify database name `codeverse`.
   Do not alter records or indexes to make checks pass.
5. Complete live two-account isolation with two dedicated authorized test accounts, then verify
   Atlas readback after harmless cross-account write attempts. Phase 8.4 remains blocked until
   then.
6. Confirm backup/restore arrangements, audit dependencies, exercise rate limits and load, review
   CSP reports, then enforce CSP when validated.

---

# 20. Phase 8.6 Blocker Remediation

Phase 8.6 updated the client build configuration and guarded the workspace route. It did **not**
restore Atlas access or establish a production API origin, so the overall verdict remains
**NOT READY**.

## 20.1 Results by blocker

| Blocker | Status | Root cause, change and evidence | Remaining limitation |
|---|---|---|---|
| Production API configuration | **PARTIALLY FIXED / BLOCKED** | `client/next.config.mjs` now rejects a missing, malformed, wrong-path, credential-bearing or query/fragment API base during the production build. With the local test base `http://localhost:5000/api` supplied to the build process (not saved in `.env`), the build passed, one generated client chunk contained that exact base, and the response CSP `connect-src` included `http://localhost:5000`. Building with no value fails with a direct `NEXT_PUBLIC_API_URL` message. The owner confirmed no production API host is provisioned. | Provision a backend host, set its real HTTPS API base in the production build environment, then rebuild and retest against that API. The local build artifact is not a production deployment artifact. |
| Atlas connectivity | **BLOCKED** | Current egress was `223.187.58.148`, different from the earlier reported `106.192.45.126/32`. Windows DNS resolved SRV/TXT and all three Atlas members; TCP/27017 succeeded. Node’s SRV query returned `ECONNREFUSED`. A read-only direct-seed Mongoose attempt reached all three hosts but each TLS handshake returned `tlsv1 alert internal error` (OpenSSL alert 80); Mongoose reported that the IP whitelist is a common cause. The backend exited before binding port 5000, so `/api/health` was unavailable. | Atlas Network Access could not be inspected from this workspace, so the allowlist mismatch is likely but not independently confirmed. Owner: inspect Atlas Network Access and authorize the actual fixed egress `/32` of the intended backend host; do not allow `0.0.0.0/0`. Also ensure the backend runtime can resolve SRV/TXT records using its configured resolver. No `.env`, record, index, TLS setting or Atlas allowlist was changed. |
| Workspace authentication | **PASS (route and fixture tests)** | `client/app/projects/[projectId]/workspace/page.tsx` now wraps workspace content in the existing `ProtectedRoute` with onboarding required. The focused workspace suite is 3/3: it verifies session-restoration loading, unauthenticated redirection without a project request, and the authenticated student's workspace/error-retry flow. In the production-client browser check, the signed-out workspace URL redirected to `/login`. `GET /api/projects/:id` independently uses the backend `authenticate` middleware and is covered by the existing API tests. | A real Firebase-authenticated student could not be retested because the API backend would not start. Fixture tests are not live authorization evidence. |
| CSP enforcement | **NOT SAFE TO ENABLE YET** | The policy remains `Content-Security-Policy-Report-Only`. No `securitypolicyviolation` events appeared on the sampled landing, login, domain or workspace browser routes. The observed policy allows inline script/style, `unsafe-eval`, Google/Firebase API origins, the configured API origin, HTTPS images, Firebase/Google frames, and blob workers. | The sample did not exercise Firebase popup sign-in, Monaco, sandbox previews or all AI/API flows; `unsafe-inline` and `unsafe-eval` remain allowed. Keep report-only until those flows are tested and a nonce/hash-based policy or verified exceptions are prepared. |

## 20.2 Regression results

| Check | Result | Evidence |
|---|---|---|
| Frontend tests | **PASS — 80/80** | 21 test files. The two added cases cover auth restoration and signed-out workspace redirection. |
| Backend tests | **PASS — 121/121** | 37 suites, isolated test database. |
| Client lint / TypeScript | **PASS** | `npm run lint` and `npx tsc --noEmit`. |
| Client production build | **PASS with local test API base** | `npm run build`; 31 app routes, including the dynamic route entries. A separate build with the API base unset failed as designed. |
| Server production build | **PASS** | `npm run build` (`tsc`). |
| Live API / `/api/health` | **BLOCKED** | Backend startup exited on Atlas connection failure; no listener was available on port 5000. A domain-page request to the configured local base failed with `ERR_CONNECTION_REFUSED` and displayed the API network error state. |
| Firebase login, dashboard, domains, projects, blueprint, roadmap, mentor, learning, profile, sign-out | **NOT TESTED in this run** | These flows require the real API to start and a real Firebase session. Prior Phase 8.1 live evidence remains historical, not a Phase 8.6 regression result. |

No dependencies were added. No `.env` file, Firebase configuration, Atlas setting, database record
or index was changed. No commit or push was made.
