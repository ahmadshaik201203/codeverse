# Phase 7 — Domain Taxonomy & Learning Catalogue Expansion Plan

**Date:** 2026-11-26
**Status:** **AUDIT + PROPOSAL ONLY.** No Atlas document, schema, seed file or frontend file was modified. Nothing was committed or pushed. Every write described below needs explicit approval first.

**Method:** read-only queries against Atlas `codeverse` (14 domains, 6 projects, 158 resources, 8 categories, plus collection inventory), and source review of the models, controllers, routes, seed scripts and the client pages that consume them. No `POST`/`PATCH`/`DELETE` was issued; Atlas counts before and after the audit are identical.

---

## 1. Verified current state

### 1.1 Domains — 14 rows in Atlas

| Category | Slug | Name | Difficulty | Description (stored) | Skills | Technologies |
|---|---|---|---|---|---|---|
| AI | `artificial-intelligence` | Artificial Intelligence | Advanced | Intelligent systems & autonomous reasoning | 4 | Python, SciPy, Prolog |
| AI | `machine-learning` | Machine Learning | Intermediate | Statistical learning & predictive models | 3 | Python, Scikit-learn, TensorFlow |
| AI | `deep-learning` | Deep Learning | Advanced | Neural networks & representation learning | 2 | PyTorch, Keras, CUDA |
| AI | `generative-ai` | Generative AI | Intermediate | Content synthesis & creative AI models | 3 | OpenAI API, Hugging Face, LangChain |
| AI | `llms` | LLMs | Advanced | Large language models & foundation systems | 3 | Pinecone, Transformers, LlamaIndex |
| AI | `nlp` | NLP | Intermediate | Text analysis, understanding & generation | 3 | NLTK, spaCy, BERT |
| AI | `computer-vision` | Computer Vision | Advanced | Image & video perception systems | 2 | OpenCV, YOLO, PyTorch |
| Data | `data-science` | Data Science | Intermediate | Insights from structured & unstructured data | 3 | Python, Pandas, Jupyter, R |
| Data | `data-analytics` | Data Analytics | Beginner | Exploratory analysis & dashboards | 3 | Tableau, PowerBI, SQL, Excel |
| Data | `data-engineering` | Data Engineering | Advanced | Pipelines, ETL, and warehouse architecture | 2 | Apache Spark, Airflow, Snowflake, Kafka |
| Data | `business-intelligence` | Business Intelligence | Beginner | KPI reporting & executive decision support | 2 | Looker, Tableau, dbt |
| Dev | `full-stack-development` | Full Stack Development | Intermediate | End-to-end web application engineering | 4 | React, Next.js, Node.js, TypeScript, MongoDB |
| Dev | `mobile-app-development` | Mobile App Development | Intermediate | iOS, Android & cross-platform apps | 3 | React Native, Flutter, Swift, Kotlin |
| Dev | `desktop-development` | Desktop Development | Intermediate | Native desktop application architecture | 2 | Electron, Tauri, Qt, .NET |

All 14 have a `category` in `AI | Data | Development`; the schema's fourth value `Infrastructure` is **unused**. Every description is a 32–44 character tagline, not a description of what the learner will do. There is **no field for learning objectives or topics** (`Domain` model: name, slug, description, category, icon, skills, technologies, difficulty, careerRoles). `icon` is stored on every row but the card component ignores it and picks an icon from the category instead.

### 1.2 Projects — 6 rows, 2 pointing at domains that do not exist

| Slug | Title | Difficulty | Time | Domain | Domain exists? |
|---|---|---|---|---|---|
| `ai-ecommerce-platform` | AI-Powered E-Commerce Platform | Intermediate | 24h | `full-stack-development` | **yes** |
| `rag-document-chat` | Autonomous RAG Knowledge Assistant | Advanced | 18h | `generative-ai` | **yes** |
| `scalable-microservices-gateway` | Scalable Microservices Gateway | Advanced | 32h | `cloud-computing` | **no** |
| `collaborative-whiteboard` | Real-time Collaborative Whiteboard | Intermediate | 20h | `full-stack-development` | **yes** |
| `churn-analytics-dashboard` | Predictive Churn Analytics Dashboard | Intermediate | 15h | `data-science` | **yes** |
| `defensive-firewall` | Defensive Firewall & Traffic Analyzer | Beginner | 10h | `cybersecurity` | **no** |

Every project has title, slug, description (103–120 chars), problem statement (221–257 chars), estimated time, 3–4 skills, 3–6 technologies, prerequisites and tags. **11 of 14 domains have zero projects**; only `full-stack-development` (2), `generative-ai` (1) and `data-science` (1) have any.

The two unmatched projects are the ones the brief names. They are present in the `projects` collection, appear in the full project library and can generate blueprints, but they are unreachable from any domain page because `domainSlug` points at a domain that was never seeded.

### 1.3 Learning resources — 158 active rows

| Category | Count | | Difficulty | Count | | Pricing | Count |
|---|---|---|---|---|---|---|---|
| languages | 30 | | beginner | 63 | | free | 148 |
| ai-ml | 25 | | intermediate | 60 | | freemium | 9 |
| roadmaps | 25 | | advanced | 35 | | paid | 1 |
| university-courses | 23 | | | | | | |
| learning-resources | 20 | | | | | | |
| books-documentation | 14 | | | | | | |
| interview-prep | 11 | | | | | | |
| project-ideas | 10 | | | | | | |

Validation recorded by the seed/validation script: **152 reachable, 6 blocked (HTTP 403 to automated clients), 0 unreachable, 0 unchecked**. The six 403s are Real Python, OpenCV docs, Codeforces, Linux Journey, O'Reilly (DDIA) and LeetCode 75 — all sites that commonly block bots and are visible to a human browser.

Quality counters: **0** duplicate URLs, **0** duplicate titles, **0** missing/empty descriptions, **0** empty `source`, `sourceUrl`, `attribution`, `licenseNote` or `tags`, **39** featured. **1** row still uses `http://` (`readings-in-database-systems`); the rest are `https://`. No titles carry stale years.

Eight categories are **resource formats** (`roadmaps`, `languages`, `university-courses`, …), not subjects. A resource has **no domain field**; domain association exists only in code, through `server/src/data/domainResourceMap.ts`, which maps a domain slug to tags and subcategories.

### 1.4 Skills and questions — what actually exists

- **No `Skill` model, no `Question` model.** The registered Mongoose models are User, Domain, Project, Blueprint, Enrollment, LearningResource, LearningCategory, UserBookmark, UserResourceProgress, XpEvent, CommunityPost.
- Learner skill scores are an **embedded array on `User`** (`skills: [{ name, score }]`), written only by `skillService.recordVerifiedSkill`, called from the mentor verification endpoint when a task passes (`+5` points, capped at 100).
- That call passes **`project.domainSlug` as the skill name** (`mentor.controller.ts`), so a passed task on the e-commerce project records a skill literally named `full-stack-development`. The UI renders that string as if it were a skill.
- Consumers: `/api/analytics/radar` (skill radar), `/api/gamification/stats` (skill profile page), `/api/portfolio/...` (public portfolio), and the dashboard "Verified skill scores" card.
- **Assessment questions do not exist inside CodeVerse.** "Mock interview" and "Interview preparation" call an external Stack Exchange proxy (`/api/integrations/interview/questions`). No question bank, no answers, no attempts, no scoring.
- Atlas has **empty orphan collections `skills` and `userskills`** (0 documents each) with **no code reading or writing them**. `questions` does not exist as a collection at all. `roadmaps`, `roadmaptasks`, `codingchallenges`, `codingsubmissions`, `projectprogresses` are also empty and unused by current code paths.

### 1.5 Frontend surfaces

| Surface | Behaviour |
|---|---|
| `/dashboard/domains` | Loads `/api/domains`; client-side search + category tabs hardcoded to `All, AI, Data, Development` — **no Infrastructure tab**, so new Infrastructure domains are only visible under "All" |
| `/domains/[slug]` | Loads `/api/domains/:slug`. **On any failure (including 404) it fabricates a domain** with a generic description, invented skills, technologies and roles ("Deep dive into modern engineering principles…") |
| `/domains/[slug]/projects` | Loads projects by domain; unknown slug silently renders "0 available" with an empty state |
| `/dashboard/projects` | Server-side search/difficulty/tag/sort; tags hardcoded `All, Web, API, AI, SaaS, Industry`; no domain filter |
| `/projects/[projectId]` | Full detail, no link back to the project's domain; does show recommended resources via `RelatedResources` |
| `/dashboard/learn` | Category/difficulty/pricing/search filters, 12 per page, bookmarks and completion; no domain filter and no domain field on cards |
| `components/Domains.tsx` (marketing) | Hardcoded **23 domains** in four tabs; the 9 that do not exist in Atlas (`voice-ai`, `reinforcement-learning`, `ai-agents`, `robotics`, `big-data`, `devops`, `cloud-computing`, `cybersecurity`, `blockchain`) all link to `/domains/{slug}` — which then shows the fabricated content above. Hero claims "18+ Industry domains"; the database has 14 |
| Skill surfaces | `/dashboard/skills` is labelled "Skill gap" in the nav but is a verified-score profile, not a gap analysis; `/dashboard/analytics` renders the radar from `user.skills` |

---

## 2. Findings

Severity: **H** = user-visible wrong or misleading content, **M** = structural gap, **L** = hygiene.

| # | Sev | Finding | Evidence |
|---|---|---|---|
| 1 | H | **Fabricated domain content on 404.** The domain detail page invents a description, skills, stack and roles when the API fails. Combined with marketing links to 9 non-existent domains, visiting e.g. `/domains/robotics` presents invented data as if it were a CodeVerse domain. | `client/app/domains/[slug]/page.tsx` catch block; `getDomainBySlug` returns 404 for a missing slug |
| 2 | H | **Marketing taxomomy ≠ database taxonomy.** 23 domains marketed, 14 exist, "18+" claimed, 4 marked "Launching soon" (Cloud, DevOps & SRE, Cybersecurity, Blockchain) although Cloud/DevOps/Cyber slugs already appear in project data. | `components/Domains.tsx`, `components/Hero.tsx` |
| 3 | H | **Skill names are domain slugs.** A verified task records `full-stack-development` as the learner's skill; the profile and radar then display that. No display names, no skill catalogue, no mapping from domain → skills. | `mentor.controller.ts` → `recordVerifiedSkill(project.domainSlug, 5)` |
| 4 | M | **Two orphan projects.** `scalable-microservices-gateway` and `defensive-firewall` reference `cloud-computing` / `cybersecurity`, which do not exist. They are invisible on domain pages and inflate the "6 projects" count without a home. | project rows above |
| 5 | M | **11 domains have no projects**, so "Browse domain projects" leads to an empty state for most of the catalogue. | project→domain join |
| 6 | M | **Domain descriptions are taglines, and no learning objectives/topics exist.** The schema cannot express what a learner will know after a domain. | Domain model + stored rows |
| 7 | M | **Domain↔resource association is code-only and partly wrong.** `desktop-development` maps to `['systems','architecture']` and pulls in 18 unrelated resources (C/C++, Rust, networking, databases, distributed systems). `business-intelligence` and `data-analytics` resolve to the *same* SQL set (6 vs 7 of 7 identical), with no BI/visualisation material. `artificial-intelligence` (28) and `machine-learning` (39) overlap heavily. | `domainResourceMap.ts` + Atlas counts |
| 8 | M | **No domain page shows learning resources.** Resources surface only on project detail pages and the Learn catalogue. | domain detail component |
| 9 | M | **The Learn catalogue cannot be filtered by domain or skill**, only by format-category, difficulty, pricing and text. | `/dashboard/learn` |
| 10 | M | **Skills/questions are not first-class**, despite two empty collections (`skills`, `userskills`) and mock-interview copy that implies an in-product assessment. | collection inventory + models |
| 11 | M | **No admin CRUD for domains/projects.** Only `resources` has admin endpoints; domains and projects are seed-script only, so taxonomy changes require a deploy-time script. | `admin.routes.ts`, `seedDomains.ts` |
| 12 | L | **Unused `icon` field**; the card derives its icon from `category`. | `DomainCard.tsx` |
| 13 | L | **Project library tags are hardcoded**; a new taxonomy tag (e.g. `Security`) would be un-filterable. | `dashboard/projects/page.tsx` |
| 14 | L | **One `http://` resource URL** and six bot-blocked (403) links; all need human spot-checks before being promoted. | resource rows |
| 15 | L | **Seed scripts upsert with `$set` on the whole document.** Re-running `seedDomains` overwrites any hand-edited domain fields; re-running `seedProjects` rewrites `domainSlug`. Safe for slugs, not for curation. | seed scripts |

**Not found:** duplicate domains, duplicate projects, duplicate resources, missing project descriptions, missing resource descriptions, broken *reachable* classification, or any existing `cloud-computing` / `cybersecurity` domain row.

---

## 3. Proposed 16-domain taxonomy

14 existing + 2 Infrastructure domains. **Recommendation, not applied.**

| # | Category | Slug | Name | Difficulty | One-line description (proposed) |
|---|---|---|---|---|---|
| 1 | AI | `artificial-intelligence` | Artificial Intelligence | Advanced | unchanged |
| 2 | AI | `machine-learning` | Machine Learning | Intermediate | unchanged |
| 3 | AI | `deep-learning` | Deep Learning | Advanced | unchanged |
| 4 | AI | `generative-ai` | Generative AI | Intermediate | unchanged |
| 5 | AI | `llms` | LLMs | Advanced | unchanged |
| 6 | AI | `nlp` | NLP | Intermediate | unchanged |
| 7 | AI | `computer-vision` | Computer Vision | Advanced | unchanged |
| 8 | Data | `data-science` | Data Science | Intermediate | unchanged |
| 9 | Data | `data-analytics` | Data Analytics | Beginner | unchanged |
| 10 | Data | `data-engineering` | Data Engineering | Advanced | unchanged |
| 11 | Data | `business-intelligence` | Business Intelligence | Beginner | unchanged |
| 12 | Dev | `full-stack-development` | Full Stack Development | Intermediate | unchanged |
| 13 | Dev | `mobile-app-development` | Mobile App Development | Intermediate | unchanged |
| 14 | Dev | `desktop-development` | Desktop Development | Intermediate | unchanged |
| 15 | **Infrastructure** | `cloud-computing` | **Cloud Computing** | Intermediate | Cloud platforms, containers & elastic infrastructure |
| 16 | **Infrastructure** | `cybersecurity` | **Cybersecurity** | Beginner | Network defense, secure systems & threat detection |

No existing slug, name, category or difficulty is changed by this proposal. The two additions use the already-allowed `Infrastructure` category, which today has no rows.

### 3.1 Cloud Computing

| Field | Proposed value |
|---|---|
| **Name / slug** | Cloud Computing / `cloud-computing` |
| **Category / difficulty** | Infrastructure / Intermediate |
| **Description** | "Cloud platforms, containers & elastic infrastructure" (matches the 32–44 char house style and states the subject, not a promise) |
| **Skills** | Cloud Architecture · Container Orchestration · Infrastructure as Code · Cloud Networking & IAM |
| **Technologies** | AWS · Azure · GCP · Docker · Kubernetes · Terraform |
| **Career roles** | Cloud Engineer · Platform Engineer · DevOps Engineer |
| **Related project (already in Atlas)** | `scalable-microservices-gateway` — Advanced, 32h, Node.js/Redis/Docker/Nginx/Kafka |
| **Suggested additional projects (proposed, not created)** | (a) *Containerised deployment of the existing full-stack app* — Dockerfile, compose, CI/CD, managed database; (b) *Serverless image-processing pipeline* — object storage trigger, queue, worker, IaC; (c) *Observability add-on to the gateway* — metrics, dashboards, alert rules, load test |

**Learning objectives (proposed, new field)**

1. Explain the IaaS/PaaS/SaaS service models and the shared-responsibility boundary for a deployed workload.
2. Design a segmented cloud network (VPC, subnets, routing, security groups) with least-privilege IAM.
3. Containerise a multi-service application and operate it on a managed orchestrator with health checks and scaling rules.
4. Provision repeatable environments with infrastructure-as-code and a CI/CD pipeline.
5. Instrument a deployment with logs, metrics and alerts, and reason about cost and failure domains.

**Beginner → advanced topics**

- **Beginner:** cloud service models; regions/zones; compute vs storage vs managed services; accounts, budgets and the free tier; Linux and SSH basics; first container with Docker.
- **Intermediate:** VPC design and security groups; IAM roles and policies; object storage and managed databases; container registries; Kubernetes Deployments, Services and ConfigMaps; CI/CD fundamentals; reverse proxies and TLS.
- **Advanced:** autoscaling and load balancing; service discovery; multi-service gateways, rate limiting, caching and circuit breakers; Terraform modules and state; observability (metrics, traces, logs); cost optimisation; multi-region and disaster recovery; secrets management.

**Relevant existing catalogue resources (verified by slug, no new links invented)**

| Slug | Title | Format |
|---|---|---|
| `devops-roadmap` | DevOps Roadmap (roadmap.sh) | roadmap — tags include `cloud`, `docker`, `ci-cd` |
| `docker-curriculum` | Docker Curriculum | tutorial — tags include `docker`, `devops`, `deployment` |

That is the entire genuine cloud coverage today: **2 of 158**. There is no AWS/Azure/GCP, Kubernetes, Terraform, networking or IAM material.

**Additional resources needed (slots to fill and verify before seeding — no URLs asserted)**

1. One official getting-started guide per major provider (AWS / Azure / GCP) — three separate entries.
2. Kubernetes official concepts/tutorial track.
3. Terraform (or OpenTofu) getting-started + module design.
4. Cloud networking & IAM primer.
5. One free university/industry course on distributed systems or cloud architecture.
6. One hands-on lab platform entry (guided cloud labs).
7. A book or long-form reference on designing cloud-native systems.
8. A cost/observability primer.
9. Project-idea entry for a deployable service (if a suitable list entry is verified).

Each candidate must be checked with the existing `seed:resources` / `validate:resources` flow before it becomes a row.

### 3.2 Cybersecurity

| Field | Proposed value |
|---|---|
| **Name / slug** | Cybersecurity / `cybersecurity` |
| **Category / difficulty** | Infrastructure / Beginner (entry point; the topic ladder runs to advanced — see note) |
| **Description** | "Network defense, secure systems & threat detection" |
| **Skills** | Network Security · Threat Detection · Cryptography Fundamentals · Secure Configuration |
| **Technologies** | Wireshark · Nmap · Burp Suite · Linux · Python (Scapy) |
| **Career roles** | Security Analyst · SOC Analyst · Penetration Tester |
| **Related project (already in Atlas)** | `defensive-firewall` — Beginner, 10h, Python/Scapy/Wireshark concepts |
| **Suggested additional projects (proposed, not created)** | (a) *Web application security review* — run and document OWASP-class tests against an intentionally vulnerable local app, write findings + fixes; (b) *Log triage console* — ingest sample auth logs, detect brute-force patterns, produce an incident report; (c) *Hardened Linux baseline* — least-privilege service, firewall rules, auditing, before/after evidence |

Difficulty note: the existing related project is Beginner, so the domain is proposed as Beginner to match the entry point. If the catalogue convention is "minimum level to start", that is consistent; if it is "typical level", consider `All Levels` (already in the enum) instead. **Recommendation:** keep Beginner and document the ladder, because the only project is a beginner on-ramp.

**Learning objectives (proposed)**

1. Apply the CIA triad and the attacker/defender model to a concrete system.
2. Read a packet capture and explain TCP/IP, DNS and TLS behaviour in it.
3. Identify common web vulnerabilities (injection, broken access control, XSS, misconfiguration) and their mitigations.
4. Harden a Linux host and a small network: least privilege, patching, logging, firewall rules.
5. Explain symmetric/asymmetric cryptography, hashing and TLS at a working level, including common misuse.
6. Triage an alert, write a finding with severity and evidence, and propose a fix.

**Beginner → advanced topics**

- **Beginner:** security vocabulary and ethics; CIA triad; OSI/TCP-IP; IP addressing, ports and protocols; Linux permissions; password hashing; phishing and social engineering; reading a Wireshark capture; basic Nmap scans in an owned lab.
- **Intermediate:** web security (OWASP-class issues, auth/session flaws, input handling); TLS and certificates; firewalls and segmentation; logging and SIEM basics; vulnerability scanning and triage; secure configuration baselines; scripting detectors in Python; incident report writing.
- **Advanced:** threat modelling; exploitation and privilege escalation in lab environments; detection engineering (signatures vs behaviour); cryptography pitfalls and key management; supply-chain and container security; cloud IAM attacks; red-team/blue-team exercises; forensics fundamentals.

**Relevant existing catalogue resources (verified)**

| Slug | Title | Why it fits |
|---|---|---|
| `cybersecurity-roadmap` | Cyber Security Roadmap (roadmap.sh) | direct topical roadmap |
| `stanford-cs144` | CS144: Introduction to Computer Networking | TCP/IP foundation |
| `computer-networking-top-down` | Computer Networking: A Top-Down Approach | networking reference |
| `bash-guide` | Bash Guide | shell/Linux prerequisite |
| `mit-missing-semester` | The Missing Semester of Your CS Education | tooling/Linux prerequisite |
| `linux-journey` | Linux Journey | Linux fundamentals — **currently recorded 403 (bot-blocked); verify manually before recommending** |

**6 of 158** are plausibly relevant, and only two are security-specific. No OWASP, web-security lab, cryptography or detection material exists.

**Additional resources needed (slots to verify before seeding)**

1. OWASP Top 10 (official) and a companion web-security lab platform.
2. Cryptography primer (course or book).
3. Network security / packet analysis course (beyond the roadmap).
4. Linux hardening or blue-team/SOC fundamentals.
5. Threat modelling or secure-coding guide.
6. One hands-on capture-the-flag/practice platform entry.
7. Cloud security fundamentals (IAM, shared responsibility) — can share the Cloud Computing entries.
8. Incident-response/reporting reading.

### 3.3 Domain data model change this requires (proposal)

The brief asks for descriptions, objectives, technologies, topics and suggested projects. Today the model can hold description, technologies, skills and roles only. Recommended additive change (no existing row rewritten):

```
Domain {
  ...existing fields,
  learningObjectives: string[]   // 4–6, outcomes phrased as capabilities
  topics: { level: 'beginner'|'intermediate'|'advanced', items: string[] }[]
  relatedProjectSlugs: string[]  // optional; currently derivable from Project.domainSlug
}
```

`relatedProjectSlugs` is optional and should stay empty unless the single `domainSlug` relation proves insufficient — projects already carry `domainSlug`, and duplicating the relation invites drift. Default recommendation: **do not add it**.

---

## 4. Six-project mapping

Verified against Atlas; no classification changed.

| Project | Difficulty | Time | Domain (existing?) | Skills | Stack | Assessment |
|---|---|---|---|---|---|---|
| AI-Powered E-Commerce Platform | Intermediate | 24h | full-stack-development ✅ | Next.js App Router, Payments, Vector Search, NoSQL Modeling | Next.js, Express, MongoDB, Gemini AI, Stripe, Tailwind | fits; 24h is realistic for a scoped build |
| Autonomous RAG Knowledge Assistant | Advanced | 18h | generative-ai ✅ | Embeddings, LangChain, Prompting, Chunking | Python, FastAPI, LangChain, Pinecone, OpenAI | fits; "Advanced" is right for retrieval orchestration |
| Scalable Microservices Gateway | Advanced | 32h | cloud-computing ❌ | System Design, Redis, Event Brokers, Dockerization | Node.js, Redis, Docker, Nginx, Kafka | fits Advanced; 32h is the longest, consistent |
| Real-time Collaborative Whiteboard | Intermediate | 20h | full-stack-development ✅ | WebSockets, Canvas, OT | React, Socket.io, Node.js, Canvas, Redis | fits |
| Predictive Churn Analytics Dashboard | Intermediate | 15h | data-science ✅ | Wrangling, Classification Metrics, Dashboarding | Python, Pandas, Scikit-Learn, Streamlit, PostgreSQL | fits; tag `AI` is loose — it is analytics, not AI |
| Defensive Firewall & Traffic Analyzer | Beginner | 10h | cybersecurity ❌ | Packet Analysis, TCP/IP, Signature Matching | Python, Scapy, Wireshark concepts | **classification question:** raw-socket capture and signature matching are usually intermediate; keep Beginner only if the project is heavily scaffolded. Recommendation: keep for now, revisit when the domain is added. |

**Blueprint compatibility — verified.** `buildPrompt` in `ai.controller.ts` consumes only the project's title, difficulty, description, problem statement, technologies, skills and estimated time. It never looks up the domain, so **all six projects can generate a blueprint today**, including the two orphaned ones. Blueprints are upserted per `{userId, projectId}`; only one blueprint exists on Atlas (the test account, on `ai-ecommerce-platform`). Adding the two domains changes navigation and recommendations, **not** blueprint generation.

**Recommendation:** leave every project's `domainSlug`, difficulty, technologies and skills as they are. The only mapping work needed is the two domain insertions; the projects already point at the right slugs.

---

## 5. Skills & questions architecture proposal

### 5.1 What should exist (recommendation)

**Skill catalogue**

```
Skill {
  slug: string            // unique, lowercase, e.g. "container-orchestration"
  name: string            // display, e.g. "Container Orchestration"
  description: string     // one sentence, what competence means
  domainSlugs: string[]   // 1..n domains that teach it
  aliases: string[]       // normalisation: "k8s", "kubernetes", "docker orchestration"
  levels?: { beginner: string; intermediate: string; advanced: string }  // descriptors, optional
  active: boolean
}
```

Use the **existing empty `skills` collection** rather than inventing a new one; a new collection would leave another orphan.

**User skill state**

Two options, both viable:

- **A (recommended, lower risk):** keep the embedded `User.skills[]` for scores, and add `skillSlug` alongside `name` so scores resolve to the catalogue. Requires a backfill that maps current names (`full-stack-development`, plus any legacy `Node.js` from tests) through aliases.
- **B:** move to a `UserSkill { userId, skillSlug, score, lastAwardedAt, sources[] }` collection using the empty `userskills` collection. Cleaner for queries and history; requires migrating embedded data and touching every consumer (radar, gamification stats, portfolio, skills page).

Recommendation: **A now, B only if scoring history or per-source audit becomes a requirement.** A keeps the current write path (`recordVerifiedSkill`) and all consumers working.

**Assessment questions**

```
Question {
  slug: string
  domainSlug: string
  skillSlug: string
  level: 'beginner' | 'intermediate' | 'advanced'
  type: 'single-choice' | 'multi-choice' | 'short-answer'
  prompt: string
  options?: { id: string; text: string }[]
  correctOptionIds?: string[]     // never serialised to the client
  acceptedAnswers?: string[]      // hashed or normalised; never serialised
  explanation: string             // shown after grading
  status: 'draft' | 'published' | 'retired'
  authoredBy: ObjectId            // admin/faculty user
  version: number
}
```

```
AssessmentAttempt {
  userId, questionId, domainSlug, skillSlug,
  submittedAnswer, isCorrect, awardedPoints,
  createdAt
}
```

Indexes: `Question { domainSlug, skillSlug, level, status }`, unique `slug`; `AssessmentAttempt { userId, createdAt }` and `{ userId, questionId }`.

### 5.2 Relationships

```
Domain 1—n Skill          (Skill.domainSlugs)
Skill 1—n Question        (Question.skillSlug)
User 1—n UserSkill        (embedded or collection)
User 1—n AssessmentAttempt
Project n—1 Domain        (already exists via domainSlug)
```

The existing `recordVerifiedSkill(project.domainSlug, 5)` should become `recordVerifiedSkill(skillSlug, points)` with an explicit domain→skill award map (e.g. `full-stack-development` → `backend-apis` + `database-design`), so a verified task credits named competencies instead of a slug. That is a **behaviour change** and needs its own approval and tests.

### 5.3 API surface (proposed)

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/skills` | authenticated | catalogue, optional `?domain=` |
| `GET /api/skills/:slug` | authenticated | skill + domains + resources |
| `GET /api/domains/:slug/skills` | authenticated | skills for a domain (can be derived from the catalogue) |
| `GET /api/assessment/questions?domain=&level=&limit=` | authenticated | published questions **without** answers |
| `POST /api/assessment/attempts` | authenticated | server grades, records attempt, may award points |
| `GET /api/assessment/attempts/me` | authenticated | the caller's own history only |
| `POST /api/admin/skills`, `PATCH /api/admin/skills/:slug` | `requireRole('admin')` | catalogue writes |
| `POST /api/admin/questions`, `PATCH /api/admin/questions/:slug` | `requireRole('admin','faculty')` | authoring; publish/retire |
| `GET /api/admin/assessment/summary` | `requireRole('admin','faculty')` | aggregate only, no per-user answer leak |

Never return `correctOptionIds`, `acceptedAnswers` or `explanation` before grading. Grade on the server; a wrong client answer must not be able to award points.

### 5.4 Frontend usage (proposed)

- **Domain page:** replace the fabricated fallback with an honest "Domain not found"; add a "Skills you will build" section fed by the catalogue and a "Learning resources" block (currently missing).
- **Skill profile (`/dashboard/skills`):** show display names, the domain each skill belongs to, and a real gap view (target level vs current score) — this is what the nav label "Skill gap" already promises.
- **Assessment:** a new `/dashboard/practice` (or `/dashboard/skills/[slug]/practice`) that loads questions by domain, submits attempts, shows explanations after grading, and never renders answers in the DOM beforehand.
- **Interview prep:** keep the external Stack Exchange feed as discovery; label it clearly as external practice, not CodeVerse assessment.
- **Portfolio:** resolve embedded skill names to catalogue display names so public pages do not show raw slugs.

### 5.5 Seed-data structure (only after approval)

```
server/src/data/skills.ts      // Skill[] with slug/name/domainSlugs/aliases
server/src/data/questions.ts   // Question[] grouped by domain; authored, reviewed
server/src/scripts/seedSkills.ts
server/src/scripts/seedQuestions.ts   // refuses to run if its domain/skill is missing
```

Validation rules for seeds: unique slug; `domainSlugs` must all exist; `skillSlug` must exist for every question; single-choice questions need ≥2 options and exactly one correct; every question needs an explanation and an author; no question may be published without review. The scripts should upsert by slug and **refuse to publish** rows referencing a missing domain — exactly the guard `seedProjects` already prints as a warning but does not enforce.

Do **not** seed questions until the two domains exist and someone has actually authored and reviewed the content. An empty assessment surface is better than invented questions.

### 5.6 Validation and ownership requirements

- Catalogue writes: `requireRole('admin')` (skills) / `admin|faculty` (questions), re-read from MongoDB, never from the token alone.
- Attempts: `userId` always from `req.user.id`; a request-supplied id is ignored. Unique index prevents duplicate attempt spam per question; add a per-user rate limit.
- Scoring: server-only increments, clamp 0–100, same `recordVerifiedSkill` guarantees (positive increments, no absolute set).
- Answer secrecy: separate serializers for public vs admin; tests must assert `correctOptionIds` never appears in a learner response.
- Deletion: retire questions with `status: 'retired'`; never delete attempts (history/audit).
- PII: aggregate admin views only; no per-user answer distribution exposed to faculty without a documented need.

---

## 6. Resource quality findings and what to do

**Verified good:** 158/158 active, no duplicate URL/title, no missing descriptions or attribution, 152 reachable, 8 categories all active with live counts, filters implemented server-side with validation (`category`, `difficulty`, `pricing`, `format`, `subcategory`, `tag`, `tags`, `q`) and the client builds them in one tested helper (`buildResourceQuery`).

**Problems to address (recommendations, no deletions):**

1. **`desktop-development` mapping is wrong** — 18 matches dominated by C/C++, Rust, networking and databases. Replace tags `systems/architecture` with desktop-specific signals (e.g. `electron`, `tauri`, `qt`, `dotnet`, `desktop`) *if* such resources exist; if none do, the honest result is an empty recommendation set rather than unrelated filler.
2. **BI and Data Analytics are duplicates** — both resolve to the same SQL set; BI lists Looker/Tableau/dbt but the catalogue has no BI-tool or dashboarding resource. Either add genuine BI entries or narrow the mapping so the two domains do not look identical.
3. **Cloud/security coverage is 2 and 6 resources** — the proposed domains need real additions (§3), not just mapping entries.
4. **No resources on domain pages** — add a `RelatedResources` block to the domain detail page once mappings are trustworthy.
5. **`http://` URL** (`readings-in-database-systems`) — upgrade after verifying the https endpoint; do not bulk-edit.
6. **Six 403s** — human spot-check, then either keep with a "may block automated checks" note or archive via the existing soft-delete endpoint. Never delete.
7. **Domain tagging is invisible to learners** — the Learn page has no domain filter; adding one requires a domain field or server-side mapping for resources. Recommendation: expose the mapping through `GET /api/resources?domain=` rather than adding a second stored relation.
8. **Seed `$set` overwrites curation** — switch domain/project seeds to `$setOnInsert` for descriptive fields, or an explicit allowlist of updatable fields, before the next seeding run.

---

## 7. Required implementation phases (each gated)

| Phase | Work | Risk | Approval needed |
|---|---|---|---|
| **7.0 — Content freeze** | Agree this document; freeze domain slugs and the 16-domain list | none | yes |
| **7.1 — Add 2 domains** | Update `seedDomains.ts` with the two entries (§3), run with `--dry-run`, then upsert; verify `domains=16`, projects untouched, counts unchanged | low: additive upsert by slug; touches `domains` only | **yes** |
| **7.2 — Model extension** | Add `learningObjectives` + `topics` to `Domain` (additive, optional), admin/seed validation, detail-page rendering | low | yes |
| **7.3 — Navigation & honesty** | Add `Infrastructure` to the domains filter; replace the fabricated 404 fallback with "not found"; reconcile marketing (`18+`, 23 links) with the real 16; add domain link on project detail | medium: user-visible copy changes | yes |
| **7.4 — Resource mapping** | Add `domainResourceMap` entries for the two domains; fix `desktop-development`; narrow BI vs Data Analytics; expose resources on domain pages; optional `?domain=` filter on `/api/resources` | medium: changes recommendations | yes |
| **7.5 — Skills catalogue** | `Skill` model on the existing `skills` collection, `skillSlug` on embedded skills, alias backfill, read APIs, display-name rendering, gap view | medium-high: touches scoring consumers | yes |
| **7.6 — Assessments** | `Question`/`AssessmentAttempt`, authoring, grading, practice UI, seeds **after** content review | high: new surface, answer secrecy | yes |
| **7.7 — Admin CRUD** | Domain/project management endpoints so taxonomy stops depending on seed scripts | medium | yes |

Ordering rationale: domains first (they unblock the orphan projects), then honesty/navigation, then resources, then skills, then assessments. Skills do not depend on assessments; assessments depend on skills.

**Tests each phase must add:** seed validation rejects a domain missing required fields; two orphan projects become visible under their domains; unknown domain returns an honest 404 in the UI; mapping counts for cloud/security are non-zero; skill award uses a catalogue slug; learner responses never include answer keys; attempt ownership is enforced between two users.

---

## 8. Risks and dependencies

| Risk | Impact | Mitigation |
|---|---|---|
| Marketing promises 23 domains while DB offers 16 | visitors see "not found" or fabricated content; credibility | 7.3 must land with 7.1, or marketing copy must change first |
| Seed `$set` overwrites curated domain/project edits | silent content loss on reseed | change to `$setOnInsert`/allowlist before running 7.1 |
| Skill name migration breaks radar/portfolio | empty or duplicated skills for existing users | alias map + backfill test; keep embedded array (option A) |
| Answer leakage in assessment APIs | assessment becomes worthless | separate serializers + regression test asserting no key in response |
| Resource mapping changes hide existing picks | learners lose recommendations | run mapping diff (before/after counts per domain) and review |
| Atlas IP allowlist rotates again | all writes/seeds blocked | verify `curl https://api.ipify.org` before each seed; never add `0.0.0.0/0` |
| 6 bot-blocked resources look "broken" in a link audit | false archive decisions | human spot-check first; archive only after confirmation |
| Adding domains shifts marketing counts and `18+` claims | inconsistent copy across app | single source for domain count, or fixed copy reviewed in 7.3 |

**Dependencies:** owner approval of the 16-domain list and the two descriptions; authoring/review of objectives and topics (human content work); verified URLs for any new resource; a decision on skill-state option A vs B; and a decision on whether `defensive-firewall` stays Beginner.

---

## 9. Verified facts vs recommendations

**Verified by this audit (read-only):**

- Atlas `codeverse` holds 14 domains, 6 projects, 158 active resources, 8 categories.
- Two projects reference domains that do not exist; 11 domains have zero projects.
- No `Skill` or `Question` model exists; `skills`/`userskills` collections are empty and unused; no `questions` collection.
- Verified tasks record `project.domainSlug` as the skill name.
- Domain detail fabricates content on API failure; marketing lists 23 domains and claims "18+".
- `desktop-development`, BI and Data Analytics resource mappings are as described.
- 0 duplicate/missing-description resources; 152 reachable / 6 bot-blocked; 1 `http://` URL.
- Blueprint generation does not read the domain, so the two orphan projects are blueprint-compatible.
- No Atlas document, seed file, schema or frontend file was changed by this phase.

**Recommendations (not applied):**

- Add `cloud-computing` and `cybersecurity` as Infrastructure domains with the content in §3.
- Keep all 14 existing domains, all 6 projects and every project classification unchanged.
- Make skills a first-class catalogue with `skillSlug` scoring and display names.
- Add assessments only with authored, reviewed questions and server-side grading.
- Fix the domain 404 fallback, the marketing taxonomy, the missing Infrastructure filter, and the three mapping problems before any new content is seeded.

---

## 10. Approval checklist

- [ ] Approve the 16-domain list and the two new descriptions/objectives/topics.
- [ ] Approve changing `seedDomains.ts` (and the `$setOnInsert` fix) and running it against Atlas.
- [ ] Decide: marketing copy updated in the same release, or held until 7.3.
- [ ] Approve or reject the `Domain` model extension (`learningObjectives`, `topics`).
- [ ] Choose skill-state option A (embedded + `skillSlug`) or B (`userskills` collection).
- [ ] Decide whether `defensive-firewall` stays "Beginner".
- [ ] Approve resource additions only after URLs are verified; approve the three mapping fixes.
- [ ] Confirm no commit/push until the full phase is reviewed.
