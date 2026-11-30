# Firebase Authentication — Implementation Report

Project: **CodeVerse** (`client/` Next.js 14, `server/` Express + MongoDB)
Firebase project: **`codeverse-ffed1`**
Date: 2026-11-21

Scope: Firebase **Authentication only**. Firestore, Firebase Storage and Firebase
Analytics are not imported, initialised or used anywhere.

---

## 1. Firebase SDK setup

- `firebase` `^13.0.0` was already installed in `client/`; no duplicate SDK added.
- The web config is read from `NEXT_PUBLIC_FIREBASE_*` environment variables in
  `client/lib/firebase.ts`. **There are no hardcoded fallbacks** — if a variable is
  missing, `getFirebaseApp()` throws a message naming the missing variables instead
  of silently authenticating against another project.
- Only these Firebase modules are used: `firebase/app` (`initializeApp`, `getApp`,
  `getApps`), `firebase/auth` (`getAuth`, `createUserWithEmailAndPassword`,
  `signInWithEmailAndPassword`, `signInWithPopup`, `GoogleAuthProvider`, `signOut`,
  `onAuthStateChanged`).
- The Auth instance is created lazily behind `getFirebaseAuth()` so importing the
  module during server rendering never touches browser-only APIs.

## 2. Files changed

### Client

| File | Change |
| --- | --- |
| `client/lib/firebase.ts` | Rewritten: `NEXT_PUBLIC_FIREBASE_*` only, config validation, lazy app/auth accessors. |
| `client/context/AuthContext.tsx` | Firebase session via `onAuthStateChanged`; registers the API token provider (waits for `authStateReady()`); `logout()` clears the Firebase session and any legacy `localStorage.token`. |
| `client/app/login/page.tsx` | Email/password sign-in plus Google sign-in; required error mapping; redirect to `/dashboard`. |
| `client/app/register/page.tsx` | Email/password sign-up; `auth/email-already-in-use` → required message; redirect to `/dashboard`. |
| `client/components/auth/SignInCard.tsx` | Added the "Or sign in with" Google control in the existing social slot; no layout or palette changes. |
| `client/components/auth/GoogleSignInButton.tsx` | **New.** Round social button using the existing `.cv-signin__social-btn` styles, with loading/disabled state. |
| `client/lib/api.ts` | Resolves the bearer token from a stored app JWT first, then from the Firebase token provider; `setAuthTokenProvider()`. |
| `client/components/DashboardLayout.tsx` | Sign-out action in the profile menu and sidebar (calls `logout()` then `router.replace('/login')`). |
| `client/components/ProtectedRoute.tsx` | Unchanged guard: spinner while Firebase restores, redirect to `/login` when signed out. |
| `client/__tests__/auth.test.tsx` | Added Google success / popup-blocked / popup-closed cases. |
| `client/.env.local.example` | Placeholder-only documentation of every required public variable. |
| `client/.env.local` | Firebase keys repointed to `codeverse-ffed1` (public identifiers only; `NEXT_PUBLIC_API_URL` untouched). |

### Server

| File | Change |
| --- | --- |
| `server/src/services/firebaseIdToken.ts` | Rewritten to verify ID tokens with the **Firebase Admin SDK** (`verifyIdToken`) instead of a hand-rolled x509 verifier. Same exported contract, so the existing `/api/auth/google` route still compiles unchanged. |
| `server/src/middleware/auth.ts` | `authenticate` now accepts either the app JWT (unchanged path) or a verified Firebase ID token, routing on the unverified `iss` claim and verifying whichever path is chosen. Firebase identities are mapped to an **existing** MongoDB user only. |
| `server/src/config/env.ts` | Added optional `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (only used for revocation checks / Admin operations). |
| `server/package.json` | Added `firebase-admin` `^14.5.1`. |
| `server/.env` | Added `FIREBASE_PROJECT_ID=codeverse-ffed1` (public identifier, not a secret). |
| `server/.env.example` | **New.** Placeholder-only variable documentation including the Firebase variables. |

## 3. Authentication flow

**Sign in (email/password)** — `signInWithEmailAndPassword`; errors
`auth/invalid-credential`, `auth/invalid-email`, `auth/user-not-found` and
`auth/wrong-password` all render exactly `Email or password is incorrect`.
`auth/user-disabled`, `auth/too-many-requests`, `auth/network-request-failed` and
`auth/operation-not-allowed` get specific messages. On success the router replaces
to `/dashboard`.

**Sign up** — `createUserWithEmailAndPassword`; `auth/email-already-in-use` renders
exactly `User already exists. Please sign in`. No MongoDB profile, Firestore
document or fake user data is created by the client.

**Google** — `GoogleAuthProvider` + `signInWithPopup` (with
`prompt: 'select_account'`). Errors handled: `auth/popup-blocked`,
`auth/unauthorized-domain`, `auth/account-exists-with-different-credential`,
`auth/operation-not-allowed`, `auth/network-request-failed`, `auth/too-many-requests`.
`auth/popup-closed-by-user` and `auth/cancelled-popup-request` are treated as a
cancellation and render no error.

**Session** — `onAuthStateChanged` drives the context. On restore the provider waits
for `authStateReady()` before handing out a token, so the first API calls after a
page load already carry the Firebase ID token. While restoring, `ProtectedRoute`
renders a session spinner, which prevents redirect flicker.

**Protected routes** — every page under `/dashboard` renders `DashboardLayout`, which
wraps its children in `ProtectedRoute`; unauthenticated visitors are sent to
`/login`, and signed-in visitors to `/login` or `/register` are sent to
`/dashboard`.

**Logout** — `signOut()`, clears `localStorage.token`, then replaces to `/login`.
Navigating back to `/dashboard` is blocked.

## 4. Backend token verification

`server/src/services/firebaseIdToken.ts` initialises the Admin SDK with
`projectId: FIREBASE_PROJECT_ID` and calls `verifyIdToken`, which validates the
RS256 signature against Google's published certificates plus `aud`, `iss`, `exp`,
`iat` and `sub`.

- No request body, header or query value is ever trusted for identity; email, UID
  and provider come from the verified token only.
- Revocation checking (`checkRevoked`) requires a service account, so it is enabled
  automatically when `FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` are configured
  and skipped otherwise. Signature/claim validation is identical either way.
- Error mapping: expired → `401 TOKEN_EXPIRED`, revoked → `401 TOKEN_REVOKED`,
  malformed/unknown key → `401 INVALID_TOKEN`, provider unconfigured →
  `503 AUTH_PROVIDER_NOT_CONFIGURED`.
- The middleware accepts Firebase tokens for **existing** accounts only:
  a verified UID always matches, and an email matches only when Firebase reports
  `email_verified: true` (e.g. Google). This stops an unverified email/password
  registration from claiming a pre-existing account. **No MongoDB profile is
  created** on this path.
- `requireRole` is untouched: the role is read from MongoDB on every gated request,
  so admin RBAC cannot be widened by a token.

## 5. Environment variables

Client (`client/.env.local`):

```
NEXT_PUBLIC_API_URL
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
```

Server (`server/.env`):

```
FIREBASE_PROJECT_ID=codeverse-ffed1     # required for ID-token verification
FIREBASE_CLIENT_EMAIL                   # optional, revocation checks / Admin ops
FIREBASE_PRIVATE_KEY                    # optional, never sent to the client
```

No service-account key, private key or other secret is present in client code,
`NEXT_PUBLIC_*` variables, or the repository.

## 6. Test results

### Automated

| Check | Command | Result |
| --- | --- | --- |
| Client types | `npx tsc --noEmit` | **0 errors** |
| Client tests | `npm test` | **32 passed / 32** (5 files) |
| Client lint | `npm run lint` | **Clean** |
| Client production build | `npm run build` | **Success** (all routes compiled) |
| Server types | `npx tsc --noEmit` | **0 errors** |
| Server build | `npm run build` | **Success** |
| Server tests | `npm test` | **36 passed / 36** |

### Live browser verification (real Firebase project, localhost:3000)

Performed against the running app with a real Firebase session and the Express API
on :5000.

| # | Flow | Observed |
| --- | --- | --- |
| 1 | Register new email/password | Redirected to `/dashboard`; new Firebase user created. |
| 2 | Register same email again | `User already exists. Please sign in` |
| 3 | Sign in, correct credentials | Redirected to `/dashboard`. |
| 4 | Sign in, wrong password | `Email or password is incorrect` |
| 5 | Refresh `/dashboard` | Session persisted; heading `Welcome back, …`; API requests carried the Firebase ID token (403, not 401). |
| 6 | Open `/dashboard` signed out | Redirected to `/login`. |
| 7 | Logout | Redirected to `/login`. |
| 8 | Open `/dashboard` after logout | Redirected to `/login`. |
| 9 | Backend verification | Real Firebase ID token verified by the Admin SDK → `403 ACCOUNT_NOT_PROVISIONED`. |
| 10 | Forged token | Structurally valid JWT with `iss=https://securetoken.google.com/codeverse-ffed1` and a fake signature → `401 INVALID_TOKEN`; no token → `401`. |
| 11 | Admin RBAC | Server test `forbids a student from reading the admin overview` → `403 FORBIDDEN`; `requireRole` still reads the role from MongoDB. |

### Not verified

- **Google sign-in was not completed with a real Google account.** Clicking
  "Continue with Google" opened Google's real account chooser (the Firebase project,
  provider and localhost authorized domain are therefore configured correctly), but
  no Google credentials were available in this environment, so the callback was
  never completed. Google sign-in must be treated as **implemented and exercised up
  to the provider popup, not proven end-to-end** until someone signs in with a real
  Google account.
- Admin RBAC was verified for application-JWT sessions (test 11). It could not be
  exercised for a Firebase-authenticated admin because no provisioned
  Firebase-linked admin account exists yet (see below).

## 7. MongoDB / RBAC compatibility issue (blocking data features)

Firebase authentication now succeeds, but **the dashboard's data cannot load for
Firebase-only accounts**. The APIs resolve `req.user.id` to a MongoDB user and every
data route is `authenticate`-protected; a Firebase account with no matching MongoDB
document gets:

```
403 ACCOUNT_NOT_PROVISIONED
"Your Firebase account is verified, but no CodeVerse profile is linked to it.
 This API needs a provisioned account before it can serve data."
```

This is deliberate: the brief forbids creating MongoDB profiles just to make Firebase
login work. Consequences:

- Works: authentication, session persistence, protected routes, logout, all
  Firebase error handling.
- Blocked until an account-provisioning decision is made: dashboard statistics,
  project library, domains, leaderboard, community, analytics, admin portal,
  portfolio, onboarding writes, AI mentor and every other MongoDB-backed screen.
- Existing app-JWT accounts (registered through `POST /api/auth/register`) are
  unaffected and keep working exactly as before.

Resolving this needs an explicit decision, for example: a one-off server-side
provisioning/linking step for staff-approved emails, or a deliberate
"create-profile-on-first-login" endpoint that also decides onboarding defaults. Both
are product decisions and were intentionally **not** implemented here.

## 8. Notes and follow-ups

- `server/.env`'s `MONGODB_URI` points at an Atlas cluster that is not reachable from
  this machine; the server falls back to a local `mongod` in development. This is
  pre-existing behaviour and unrelated to Firebase.
- Dedicated test accounts created in Firebase Authentication while testing
  (`login.check.2026@codeverse.test`, `signup.1795239620425@codeverse.test`,
  `check.1795237957238@codeverse.test`). Delete them from
  Firebase Console → Authentication → Users when no longer needed.
- The previous `client/.env.local` Firebase values (a different project) were replaced
  with the `codeverse-ffed1` web config. Only public identifiers were changed;
  `NEXT_PUBLIC_API_URL` was left untouched.
- If `client/.next` is ever built while `next dev` is running, restart the dev server
  and hard-reload the browser; stale dev chunks otherwise cause a hydration mismatch
  that looks like a broken sign-in page.
