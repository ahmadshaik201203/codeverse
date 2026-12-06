/**
 * Google sign-in backend boundary tests (HTTP level).
 *
 * What these cover that the provisioning tests do not: the two HTTP entry
 * points a Google sign-in can reach (`POST /api/auth/google` and
 * `POST /api/auth/session`) and the auth middleware, each exercised with a
 * token that *looks* like a Google ID token but cannot be verified. The point is
 * that no identity is ever taken from the request body and that a failed
 * verification creates no user and returns no session token.
 *
 * Mocked boundary: none for verification. `verifyFirebaseIdToken` runs the real
 * Firebase Admin SDK verifier, so a forged signature is rejected by the same
 * code path a real sign-in uses. A *successful* Google token cannot be produced
 * here without real credentials; that half is verified only in the browser.
 *
 * Database: an isolated local database whose name must end in `_test`.
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { User } from '../models/User';
import { resetRateLimits } from '../middleware/rateLimit';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_google_auth_test';
const TEST_URI = process.env.TEST_MONGODB_URI?.trim() || DEFAULT_TEST_URI;
const TEST_DB_NAME = new URL(TEST_URI.replace('mongodb://', 'http://')).pathname.replace(/^\//, '');

if (!TEST_DB_NAME.endsWith('_test')) {
  throw new Error(
    `Refusing to run: test database "${TEST_DB_NAME}" must end with "_test". ` +
      'Set TEST_MONGODB_URI to an isolated database.'
  );
}

let server: Server;
let baseUrl: string;

const b64 = (value: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * A structurally valid Google ID token with an invalid signature. Claims match
 * what a real Google sign-in produces, so only verification can reject it.
 */
const forgedGoogleToken = (overrides: Record<string, unknown> = {}): string =>
  [
    b64({ alg: 'RS256', kid: 'forged-key', typ: 'JWT' }),
    b64({
      iss: 'https://securetoken.google.com/codeverse-ffed1',
      aud: 'codeverse-ffed1',
      sub: 'forged-google-subject',
      user_id: 'forged-google-subject',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      email: 'forged.google@codeverse.test',
      email_verified: true,
      name: 'Forged Google User',
      firebase: { sign_in_provider: 'google.com', identities: {} },
      ...overrides,
    }),
    'forgedsignature',
  ].join('.');

const api = async (
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {}
): Promise<{ status: number; body: Record<string, unknown> }> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const text = await response.text();
  let body: Record<string, unknown> = {};
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = { raw: text };
    }
  }
  return { status: response.status, body };
};

const errorCode = (body: Record<string, unknown>): string | undefined =>
  (body.error as { code?: string } | undefined)?.code;

describe('Google sign-in backend boundary', () => {
  before(async () => {
    await mongoose.connect(TEST_URI);
    console.log(`[tests] isolated database: ${TEST_DB_NAME}`);
    await User.init();

    server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    if (mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase();
    }
    await mongoose.disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(async () => {
    resetRateLimits();
    await User.deleteMany({});
  });

  it('rejects an unverifiable Google ID token and issues no session', async () => {
    const response = await api('/api/auth/google', {
      method: 'POST',
      body: { idToken: forgedGoogleToken() },
    });

    assert.equal(response.status, 401);
    assert.equal(errorCode(response.body), 'INVALID_TOKEN');
    assert.equal(response.body.token, undefined);
    assert.equal(await User.countDocuments(), 0);
  });

  it('ignores a client-supplied email: identity never comes from the body', async () => {
    const response = await api('/api/auth/google', {
      method: 'POST',
      body: {
        email: 'victim@codeverse.test',
        fullName: 'Impersonated Admin',
        role: 'admin',
        uid: 'victim-uid',
        provider: 'google.com',
      },
    });

    // No idToken at all -> validation refuses before any identity lookup.
    assert.equal(response.status, 422);
    assert.equal(response.body.token, undefined);
    assert.equal(await User.countDocuments(), 0);
  });

  it('rejects a token minted for a different Firebase audience', async () => {
    const response = await api('/api/auth/session', {
      method: 'POST',
      body: { idToken: forgedGoogleToken({ aud: 'some-other-project', iss: 'https://securetoken.google.com/some-other-project' }) },
    });

    assert.equal(response.status, 401);
    assert.equal(errorCode(response.body), 'INVALID_TOKEN');
    assert.equal(await User.countDocuments(), 0);
  });

  it('fails closed in the auth middleware without creating a user', async () => {
    const me = await api('/api/auth/me', { token: forgedGoogleToken() });

    assert.equal(me.status, 401);
    assert.equal(errorCode(me.body), 'INVALID_TOKEN');
    assert.equal(await User.countDocuments(), 0);
  });

  it('rejects a malformed bearer token before any provider call', async () => {
    const me = await api('/api/auth/me', { token: 'not-a-jwt' });

    assert.equal(me.status, 401);
    assert.equal(errorCode(me.body), 'INVALID_TOKEN');
    assert.equal(await User.countDocuments(), 0);
  });
});
