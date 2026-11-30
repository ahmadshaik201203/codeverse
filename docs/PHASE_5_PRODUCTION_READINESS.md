# Phase 5 — Production Readiness & Remaining Audit Fixes

Date: 26 November 2026
Scope: privacy/terms pages, external job-description rendering, profile defaults, account-management audit, progress-write concurrency, and verification.
Explicitly untouched: the 14-domain taxonomy, the two unresolved project→domain links (`scalable-microservices-gateway`, `defensive-firewall`), the Phase 4 Atlas artefacts, `.env`, and Git history.

---

## 1. Issues found and root causes

### 1.1 Dead legal links (404)
The footer has linked `/privacy` and `/terms` since the landing page was built, but neither route existed. Every click from the footer returned the Next.js 404. Nothing else in the app linked to them.

**Cause:** the pages were never implemented; the links were added ahead of the content.

### 1.2 External job descriptions
Job listings come from the Arbeitnow board through `server/src/services/externalApis.ts` and are rendered on `/dashboard/readiness`. Inspection findings:

- There is **no `dangerouslySetInnerHTML` anywhere in the client** (verified by repository search). Every job field is interpolated as a React text node, so markup cannot execute.
- The server already reduced `description` to text, but the old helper only removed tags before entity decoding:
  `decodeEntities(value.replace(/<[^>]*>/g, ' '))`.
  Consequences:
  - `<script>alert(1)</script>` lost its tags but left `alert(1)` as visible text.
  - `&lt;script&gt;…` decoded *after* stripping, so a decoded tag survived in the returned string.
  - Malformed markup such as `<p <script>>Broken` left stray `>` fragments.
- Listing URLs were already restricted to `https:` plus the `arbeitnow.com` host, so `javascript:` / `data:` listing links were already dropped.

**Cause:** single-pass tag stripping with the wrong order, plus no explicit tests for hostile input.

### 1.3 Fabricated profile defaults
`server/src/models/User.ts` declared:

```ts
college:    { default: 'Engineering College' }
department: { default: 'Computer Science' }
year:       { default: '1st Year' }
```

Any document created without those fields — seeded, legacy, or any future creation path that omits them — displayed fabricated academic details as if the learner had supplied them. The Firebase provisioning path deliberately writes `''`, so the visible damage was mostly latent, but the defaults were a loaded gun.

The public portfolio page also rendered the values unconditionally, producing ` ()` and `Class of ` for empty fields.

**Cause:** schema defaults written for a demo, plus non-defensive rendering.

### 1.4 Account-management gaps
Audit results:

| Area | State before Phase 5 |
| --- | --- |
| Profile editing | No endpoint and no UI. Firebase accounts could never set college/department/year at all, because the client register form only collects email and password. Only the legacy `/api/auth/register` accepted them. |
| Email/password management | Firebase handles credentials. **No password-reset affordance existed** — the sign-in card explicitly documented its absence. |
| Google accounts | Google sign-in provisions a `google` account; an email conflict with a different provider is refused with `ACCOUNT_EMAIL_CONFLICT` instead of merging. Google users have no CodeVerse password. |
| Logout / session invalidation | `signOut()` clears the Firebase session, removes the legacy `token` key, and the dashboard redirects to `/login`. There is no server-side session store, so an already-issued ID token cannot be revoked before expiry. |
| Account deletion | Not implemented. Deleting a Firebase identity and the Mongo records needs Admin SDK credentials the server does not hold. |
| Auth error handling | Already mapped per Firebase error code on login, register and provisioning (`auth/user-disabled`, `auth/too-many-requests`, popup dismissal, `EMAIL_NOT_VERIFIED`, `ACCOUNT_EMAIL_CONFLICT`, …). |
| Email change | Not implemented: changing it in Firebase without syncing the Mongo record would desynchronise identity, so it needs a server-side flow. |

### 1.5 Progress-write concurrency (Phase 4 follow-up)
The Phase 4 fix performed two writes:

1. `$pull` the stale completion for a reused coordinate, then
2. `findOneAndUpdate({ 'completedTasks.key': { $ne: key } }, { $push: … })`.

Each individual write is atomic, and the conditional push prevents duplicates, but the pair is not atomic as a whole: a regeneration landing between the two operations could leave the array without the tick. It did not lose data in Phase 4 testing, but the guarantee rested on timing rather than on the database.

**Cause:** expressing a read-modify-write as two separate updates.

---

## 2. Fixes

### 2.1 `/privacy` and `/terms`
- New shared layout `client/components/legal/LegalDocument.tsx` (Navbar, article, Footer; copy stays in the page that owns it, so it is editable without touching layout).
- New pages `client/app/privacy/page.tsx` (11 sections) and `client/app/terms/page.tsx` (10 sections).
- The copy is derived from the implementation, not a template:
  - stored fields: Firebase identity (email, display name, provider uid), optional profile fields, enrolments and ticked tasks, XP/level/streak/badges/skills, bookmarks and resource progress, AI blueprints, public portfolio contents;
  - passwords stay with Firebase and are never received by the server;
  - Gemini receives the prompt/code text; mentor conversations are **not** written to the database, blueprints are;
  - Arbeitnow/GitHub/Stack Exchange/dev.to are public lookups with no personal data sent;
  - browser storage: Firebase session plus two device preferences, no analytics or advertising cookies;
  - deletion is described honestly as requiring the operator, because the product has no self-service deletion.
- No company name, legal entity, postal address, support address, jurisdiction clause or certification claim is invented. Both pages state that the deployment publishes no support address yet and mark that as something the operator must add.

### 2.2 Job-description rendering
`server/src/services/externalApis.ts` now strips in a loop until the string stops changing, and `stripMarkup` removes:

- `<script>`/`<style>` blocks **with their contents** (including an unterminated block, which swallows the rest),
- HTML comments,
- every remaining tag,
- stray `<` / `>` left by malformed markup.

Control characters are removed and whitespace collapsed. Results stay plain text and are rendered as text; no sanitizer dependency was added because HTML is never retained.

### 2.3 Honest profile defaults
- `User.ts` defaults for `college`, `department`, `year` are now `''`. No migration and no writes to existing records: documents that already contain real values keep them, and the two existing accounts were not modified.
- The portfolio page now shows `Institution not provided` / `Year not provided` instead of ` ()` / `Class of `.
- Settings shows empty fields as empty with “Not provided” placeholders and a year option `Not provided`.

### 2.4 Profile editing (implemented) and password reset (implemented)
- `PATCH /api/auth/me` (`updateProfile` in `auth.controller.ts`): allowlisted fields only — `fullName`, `college`, `department`, `year`, `bio`, `githubUrl`, `linkedinUrl`, `portfolioWebsite`. `$set` is built solely from that allowlist, so `role`, `xp`, `badges`, `email`, `firebaseUid` and ownership fields are unreachable. `year` is an enum, links must be `http(s)`, an empty string clears a field, and the query is scoped to the authenticated user id.
- Settings page: new “Learner profile” form that loads `GET /auth/me`, saves through the PATCH endpoint, reports success inline, and updates the auth context. Email is displayed read-only with “Managed by your sign-in provider.”
- Login page: “Forgot password?” calls Firebase `sendPasswordResetEmail`. It validates that an address is present, never reveals whether an account exists (`auth/user-not-found` falls through to the same generic notice), and explains that Google sign-ins have no CodeVerse password.

### 2.5 Atomic task completion
`server/src/controllers/progress.controller.ts` now performs **one** pipeline update:

- `$filter` keeps every entry except one whose key matches this coordinate and whose text differs (a stale record from a regenerated blueprint);
- `$cond` appends the tick only when the filtered list does not already contain that key.

Because both stages read the same filtered value (bound through `$let`), a concurrent tick can neither duplicate an entry nor drop a valid one, and entries for other coordinates are untouched. `duplicate` in the response now reflects whether the completion was already stored before the write. `{userId, projectId}` scoping is unchanged.

Two implementation details worth recording:
- Mongoose requires `updatePipeline: true` for an aggregation-pipeline update.
- An earlier version checked the append condition against the *pre-image* (`$in` over `completedTasks`), which silently dropped the key when replacing a stale entry; the concurrency test caught it, and the check now reads the filtered list.

---

## 3. Security improvements

1. External text can no longer carry script/style bodies, decoded tag payloads or malformed tag fragments into the client; listing URLs remain limited to `https` on Arbeitnow hosts.
2. Profile writes are strictly allowlisted and self-scoped; role/XP/identity escalation through the endpoint returns `400 VALIDATION_ERROR`.
3. Password reset uses Firebase’s flow and deliberately does not disclose account existence.
4. Task completion is now atomic at the database level, closing a race between blueprint regeneration and a concurrent tick.
5. Fabricated personal data was removed from the data model, so the product no longer asserts an education the learner never entered.
6. No authentication or authorization was weakened; Firebase token verification is unchanged, and no secret or `.env` file was read, printed or modified.

---

## 4. Tests added and results

### Added
`server/src/__tests__/integrations.test.ts`
- **Neutralises hostile job markup and drops dangerous listing links** — a hostile board payload covering `<script>` in title/company/description, `onmouseover`/`onerror`, entity-encoded markup, malformed `<p <script>>`, `javascript:` and `data:` URLs. Asserts no `<`/`>`, no `javascript:`, no `on*=` handlers, no `alert(` in any card field, exactly the three safe listings survive, legitimate wording (`Build safe pages & ship them.`, `We build tooling for teams & students.`) is preserved, and the serialised response contains no script tag or handler.

`server/src/__tests__/phase-a.api.test.ts`
- **Never invents a college, department or year** — a user created without those fields stores `''`.
- **Lets a learner edit only their own profile fields** — updates and clears fields, rejects `javascript:` URLs and invalid years, rejects an anonymous PATCH, returns no password hash, leaves `role`/`xp`/`email` untouched when supplied in the body, and confirms a second account’s profile is unchanged.

`server/src/__tests__/phase-c.api.test.ts`
- **Records concurrent ticks once and never loses a parallel update** — eight simultaneous identical completions collapse to one entry; three simultaneous distinct completions are all recorded; after a regenerated blueprint, a stale coordinate is replaced while ticks recorded alongside it survive, with the correct text.

### Results
| Check | Result |
| --- | --- |
| Server tests (`npm test`) | **102 / 102 passed**, 28 suites (was 98; +4) |
| Server TypeScript (`npx tsc --noEmit`) | 0 errors |
| Server build (`npm run build`) | success |
| Client tests (`npx vitest run`) | **50 / 50 passed**, 8 files |
| Client TypeScript (`npx tsc --noEmit`) | 0 errors |
| Client build (`npx next build`) | success; `/privacy` and `/terms` prerendered |

---

## 5. Browser verification

Verified in the packaged desktop browser against the running dev server.

**Legal pages**
- `/privacy` at 1280 px and 1440 px: 11 sections, footer present, no horizontal overflow (`scrollWidth` 1263 ≤ 1280).
- `/terms` at 1440 px: 10 sections, footer present, no overflow (1423 ≤ 1440).
- `/privacy` at 390 × 844: no overflow (374 ≤ 390), heading wraps inside the container.
- `/terms` at 390 × 844: no overflow (374 ≤ 390).
- Footer links resolve to `/privacy` and `/terms`; both return HTTP 200.

**Profile defaults and editing**
- Settings loaded the signed-in account and showed empty college/department/year with a `Not provided` year option — no fabricated values.
- Filling college, department, year, bio and GitHub then saving produced the inline “Profile saved.” status; the API response and the database row matched, and `role` stayed `student` with `xp` `0`.
- Clearing the three academic fields and reloading `/portfolio/<username>` showed `Institution not provided` and `Year not provided`, with no empty parentheses.

**Job listings**
- `/dashboard/readiness` returned live Arbeitnow data: “Showing 4 roles for backend”, four cards, descriptions rendered as plain text with no `<`/`>` in any card paragraph.

**Authentication**
- Forgot password with an empty email produced “Enter the email address you signed up with…”, with no Firebase request.
- Forgot password for the existing test account produced the generic success notice (one real reset email was requested; no further sends were made).
- Sign out navigated to `/login` and removed the legacy `token` key from `localStorage`.

Not verified in the browser: account deletion, email change, Google account linking (not implemented), and any cross-account data isolation via the UI (covered by API tests instead).

---

## 6. Environment limitation during verification

MongoDB Atlas was **unreachable from this machine** for the whole verification run (“Could not connect to any servers in your MongoDB Atlas cluster”). Earlier phases had connected, so this is an external allow-list/network change, not a code change.

Consequence: the API was run against an isolated local database `codeverse_phase5_ui` (`mongodb://127.0.0.1:27017`) for the browser checks. All findings above about rendered behaviour come from that instance and from the test suites; **nothing in Atlas was written, migrated or deleted**, and the Phase 4 blueprint/enrolment records remain as they were. When Atlas access is restored, re-run the app against it and re-confirm the profile save and portfolio empty state there.

No schema migration was applied. The account that was edited for verification exists only in the local `codeverse_phase5_ui` database.

### Read-only check to run when Atlas is reachable
To find accounts whose stored values are exactly the old placeholders (they may be genuine input or leftovers — review before any change):

```js
db.users.find(
  { $or: [
      { college: 'Engineering College' },
      { department: 'Computer Science' },
      { year: '1st Year' }
  ] },
  { email: 1, college: 1, department: 1, year: 1 }
)
```

No bulk update is recommended: the placeholder strings are indistinguishable from values a learner may have typed.

---

## 7. Features still incomplete

| Feature | Why it is not done | What it needs |
| --- | --- | --- |
| Self-service account deletion | Deleting the Firebase identity requires Admin SDK credentials the server does not have, and record deletion needs a retention decision | Firebase Admin service account, a server endpoint that re-authenticates the caller, and a documented cascade for enrolments, blueprints, bookmarks and progress |
| Email change | Firebase change + Mongo sync must be atomic from the user’s point of view | Server endpoint that verifies a fresh ID token after Firebase confirms the new address, then updates `email` |
| Password change without email | Only the reset-email flow exists | Re-authentication UI (`reauthenticateWithCredential`) plus `updatePassword`, or rely on the reset email (current behaviour) |
| Linking Google to an existing email account | Currently refused as `ACCOUNT_EMAIL_CONFLICT` by design | An explicit, verified linking flow with audit logging |
| Server-side session revocation / “sign out everywhere” | The API is stateless and verifies Firebase ID tokens | A token revocation check against Firebase or a session table |
| Per-account settings | Motion/scroll preferences are per device | Account-level preferences API and storage |
| Google users setting college/department/year at signup | Register form collects only email/password | Optional onboarding step (profile editing now covers it afterwards) |

---

## 8. Manual actions genuinely required

1. **Add a real contact/support address** to `client/app/privacy/page.tsx` and `client/app/terms/page.tsx` before publishing; both currently state that none is published.
2. **Restore Atlas network access** and re-run the profile/portfolio checks against the real database (nothing was written there in Phase 5).
3. **Decide the account-deletion policy** (operator-assisted vs. self-service) before claiming deletion in the UI; it is described honestly as operator-assisted today.
4. If the deployment uses Google sign-in alongside email/password, confirm Firebase email-enumeration protection settings, which determine whether `sendPasswordResetEmail` reveals unknown addresses (the UI already avoids distinguishing them).
5. Rotate the test account’s password if the reset email sent during verification should not remain usable.

---

## 9. Files changed

Created:
- `client/app/privacy/page.tsx`
- `client/app/terms/page.tsx`
- `client/components/legal/LegalDocument.tsx`
- `docs/PHASE_5_PRODUCTION_READINESS.md`

Modified:
- `client/app/portfolio/[username]/page.tsx` — honest empty states.
- `client/app/dashboard/settings/page.tsx` — learner profile form.
- `client/components/auth/SignInCard.tsx` — forgot-password control and notice.
- `client/app/login/page.tsx` — password reset handler and error mapping.
- `server/src/models/User.ts` — empty schema defaults.
- `server/src/services/externalApis.ts` — hardened plain-text extraction.
- `server/src/controllers/progress.controller.ts` — atomic completion pipeline.
- `server/src/controllers/auth.controller.ts` — `updateProfile`.
- `server/src/routes/auth.routes.ts` — `PATCH /api/auth/me`.
- `server/src/__tests__/integrations.test.ts`, `phase-a.api.test.ts`, `phase-c.api.test.ts` — regression tests above.

No `.env` file, secret, domain record, project-domain relation, Phase 4 artefact or Git history was changed. Nothing was committed or pushed.
