# CodeVerse

CodeVerse is an AI-powered project building, learning, and career readiness platform for college students.

## Architecture

- **Frontend:** Next.js 14, React, Tailwind CSS, TypeScript
- **Backend:** Node.js, Express, REST APIs, TypeScript
- **Database:** MongoDB
- **AI Stack:** Google Gemini API (dedicated service layer)

## Structure

- `/client` - Next.js frontend application with premium responsive UI
- `/server` - Express backend API server

## Getting Started

### Frontend / Client

```bash
cd client
npm run dev
```
Client runs on `http://localhost:3000`

### Backend / Server

```bash
cd server
npm run build
npm start
```
Server runs on `http://localhost:5000`

## Email verification and deployment

The server sends signup verification codes through Resend. Configure `RESEND_API_KEY` and
`RESEND_FROM_EMAIL` on the Render service, using a sender address on a domain verified in
Resend. Also configure `FIREBASE_PROJECT_ID`, `MONGODB_URI`, `JWT_SECRET`, and
`CORS_ORIGINS`. Leave `LEGACY_PASSWORD_AUTH` unset or set it to `false`; production
startup refuses to enable the legacy password API.

On Vercel, set `NEXT_PUBLIC_API_URL` to the Render API URL including `/api`, and provide
the public `NEXT_PUBLIC_FIREBASE_*` web configuration from Firebase. Enable Google and
email/password sign in in Firebase Authentication and add the Vercel production domain
to its authorized domains. See `server/.env.example` and `client/.env.local.example`
for variable names.
