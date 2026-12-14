/**
 * OTP and email verification security tests.
 *
 * The Firebase verifier boundary is stubbed only for the successful-token
 * route tests. The production verifier remains covered by google-auth.api.test.
 * All database operations use a dedicated `_test` database.
 */
import { after, before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { createApp } from '../app';
import { env } from '../config/env';
import { EmailOtp } from '../models/EmailOtp';
import { EmailOtpCooldown } from '../models/EmailOtpCooldown';
import { User } from '../models/User';
import { resetRateLimits } from '../middleware/rateLimit';
import { AppError } from '../middleware/error';
import { setOtpSenderForTests, issueEmailOtp, verifyEmailOtp } from '../services/emailOtp';
import { resolveFirebaseAccount } from '../services/firebaseAccount';
import * as firebaseIdToken from '../services/firebaseIdToken';
import type { VerifiedFirebaseUser } from '../services/firebaseIdToken';

const TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_auth_otp_test';
let server: Server;
let baseUrl: string;
let deliveredCodes: string[] = [];
const identities = new Map<string, VerifiedFirebaseUser>();
const b64 = (value: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const firebaseToken = (uid: string): string =>
  [
    b64({ alg: 'RS256', kid: 'test-key', typ: 'JWT' }),
    b64({
      iss: 'https://securetoken.google.com/codeverse-ffed1',
      aud: 'codeverse-ffed1',
      sub: uid,
    }),
    'test-signature',
  ].join('.');

const identity = (overrides: Partial<VerifiedFirebaseUser> = {}): VerifiedFirebaseUser => ({
  uid: 'otp-user-uid',
  email: 'otp-user@codeverse.test',
  emailVerified: false,
  displayName: 'OTP User',
  photoUrl: null,
  signInProvider: 'password',
  phoneNumber: null,
  ...overrides,
});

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
  return { status: response.status, body: text ? (JSON.parse(text) as Record<string, unknown>) : {} };
};

const errorCode = (body: Record<string, unknown>): string | undefined =>
  (body.error as { code?: string } | undefined)?.code;

const expectAppError = (code: string) => (error: unknown): boolean => {
  assert.ok(
    error instanceof AppError,
    `Expected AppError ${code}, got ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`
  );
  assert.equal(error.code, code);
  return true;
};

describe('OTP verification security', () => {
  before(async () => {
    await mongoose.connect(TEST_URI);
    await User.init();
    await EmailOtp.init();
    await EmailOtpCooldown.init();

    mock.method(firebaseIdToken, 'verifyFirebaseIdToken', async (token: string) => {
      const verified = identities.get(token);
      if (!verified) throw new AppError(401, 'INVALID_TOKEN', 'Test token is unknown.');
      return verified;
    });

    server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    setOtpSenderForTests(null);
    mock.restoreAll();
    if (mongoose.connection.db) await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(async () => {
    resetRateLimits();
    deliveredCodes = [];
    identities.clear();
    await User.deleteMany({});
    await EmailOtp.deleteMany({});
    await EmailOtpCooldown.deleteMany({});
    setOtpSenderForTests(async (_email, code) => {
      deliveredCodes.push(code);
    });
  });

  it('blocks unverified Firebase identities on protected APIs but allows OTP verification', async () => {
    const token = firebaseToken('otp-user-uid');
    identities.set(token, identity());

    const session = await api('/api/auth/session', {
      method: 'POST',
      body: { idToken: token },
    });
    assert.equal(session.status, 200);
    assert.equal((session.body.user as { emailVerified?: boolean }).emailVerified, false);

    const me = await api('/api/auth/me', { token });
    assert.equal(me.status, 403);
    assert.equal(errorCode(me.body), 'EMAIL_VERIFICATION_REQUIRED');

    const protectedApi = await api('/api/projects', { token });
    assert.equal(protectedApi.status, 403);
    assert.equal(errorCode(protectedApi.body), 'EMAIL_VERIFICATION_REQUIRED');

    const request = await api('/api/auth/email-otp/request', { method: 'POST', token });
    assert.equal(request.status, 200);
    assert.equal(deliveredCodes.length, 1);
    assert.equal((request.body as { retryAfterSeconds?: number }).retryAfterSeconds, env.otpCooldownSeconds);

    const account = await User.findOne({ firebaseUid: 'otp-user-uid' });
    assert.ok(account);
    const legacyJwt = jwt.sign(
      { id: String(account._id), email: account.email, role: account.role, version: 0 },
      env.jwtSecret
    );
    const legacyAttempt = await api('/api/auth/email-otp/verify', {
      method: 'POST',
      body: { code: deliveredCodes[0] },
      token: legacyJwt,
    });
    assert.equal(legacyAttempt.status, 403);
    assert.equal(errorCode(legacyAttempt.body), 'FIREBASE_ACCOUNT_REQUIRED');
    assert.equal((await User.findById(account._id))?.emailVerified, false);

    const verified = await api('/api/auth/email-otp/verify', {
      method: 'POST',
      body: { code: deliveredCodes[0] },
      token,
    });
    assert.equal(verified.status, 200);
    assert.equal((verified.body.user as { emailVerified?: boolean }).emailVerified, true);

    const authenticated = await api('/api/auth/me', { token });
    assert.equal(authenticated.status, 200);
  });

  it('refuses another Firebase UID even when the attacker knows the same email address', async () => {
    const ownerToken = firebaseToken('otp-owner');
    const attackerToken = firebaseToken('otp-attacker');
    identities.set(ownerToken, identity({ uid: 'otp-owner' }));
    identities.set(attackerToken, identity({ uid: 'otp-attacker', emailVerified: true }));

    const ownerSession = await api('/api/auth/session', {
      method: 'POST',
      body: { idToken: ownerToken },
    });
    assert.equal(ownerSession.status, 200);

    const request = await api('/api/auth/email-otp/request', { method: 'POST', token: ownerToken });
    assert.equal(request.status, 200);

    const attack = await api('/api/auth/email-otp/verify', {
      method: 'POST',
      body: { code: deliveredCodes[0] },
      token: attackerToken,
    });
    assert.equal(attack.status, 409);
    assert.equal(errorCode(attack.body), 'ACCOUNT_EMAIL_CONFLICT');

    const stored = await User.findOne({ email: 'otp-user@codeverse.test' });
    assert.equal(stored?.firebaseUid, 'otp-owner');
    assert.equal(stored?.emailVerified, false);
  });

  it('denies both legacy password endpoints in production even when configured on', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(env, 'isProduction');
    Object.defineProperty(env, 'isProduction', { configurable: true, value: true });

    try {
      const registration = await api('/api/auth/register', {
        method: 'POST',
        body: {
          fullName: 'Legacy User',
          email: 'legacy@codeverse.test',
          password: 'Legacy#Password2026',
          college: 'Test College',
          department: 'Engineering',
          year: '1st Year',
        },
      });
      assert.equal(registration.status, 404);
      assert.equal(errorCode(registration.body), 'AUTH_METHOD_DISABLED');

      const login = await api('/api/auth/login', {
        method: 'POST',
        body: { email: 'legacy@codeverse.test', password: 'Legacy#Password2026' },
      });
      assert.equal(login.status, 404);
      assert.equal(errorCode(login.body), 'AUTH_METHOD_DISABLED');
      assert.equal(await User.countDocuments({ email: 'legacy@codeverse.test' }), 0);
    } finally {
      if (descriptor) Object.defineProperty(env, 'isProduction', descriptor);
    }
  });

  it('retires old legacy credentials and JWTs when a verified Firebase identity links', async () => {
    const account = await User.create({
      fullName: 'Legacy Link',
      email: 'legacy-link@codeverse.test',
      password: 'Legacy#Password2026',
      emailVerified: true,
      college: 'Existing College',
    });
    const oldToken = jwt.sign(
      { id: String(account._id), email: account.email, role: account.role, version: 0 },
      env.jwtSecret
    );

    const linked = await resolveFirebaseAccount(
      identity({
        uid: 'legacy-linked-uid',
        email: account.email,
        emailVerified: true,
        signInProvider: 'google.com',
      })
    );
    assert.equal(linked.user.firebaseUid, 'legacy-linked-uid');
    assert.equal(linked.user.password ?? '', '');
    assert.equal(linked.user.authVersion, 1);
    assert.equal(linked.user.college, 'Existing College');

    const oldSession = await api('/api/auth/me', { token: oldToken });
    assert.equal(oldSession.status, 401);
    assert.equal(errorCode(oldSession.body), 'INVALID_TOKEN');
  });

  it('enforces expiry, single use, attempt limits and resend cooldown', async () => {
    const email = 'lifecycle@codeverse.test';
    await issueEmailOtp(email);
    const firstCode = deliveredCodes[0];
    const saved = await EmailOtp.findOne({ email });
    assert.ok(saved);
    assert.notEqual(saved.codeHash, firstCode);

    await assert.rejects(issueEmailOtp(email), expectAppError('OTP_COOLDOWN'));

    const wrongCode = ((Number.parseInt(firstCode, 10) + 1) % 1_000_000)
      .toString()
      .padStart(6, '0');
    for (let attempt = 1; attempt < env.otpMaxAttempts; attempt += 1) {
      await assert.rejects(verifyEmailOtp(email, wrongCode), expectAppError('INVALID_OTP'));
    }
    await assert.rejects(
      verifyEmailOtp(email, wrongCode),
      expectAppError('OTP_TOO_MANY_ATTEMPTS')
    );
    await assert.rejects(
      verifyEmailOtp(email, firstCode),
      expectAppError('OTP_TOO_MANY_ATTEMPTS')
    );

    await EmailOtp.updateOne(
      { email },
      { $set: { status: 'active', attempts: 0, expiresAt: new Date(Date.now() - 1000) } }
    );
    await assert.rejects(verifyEmailOtp(email, firstCode), expectAppError('OTP_EXPIRED'));
  });

  it('consumes a valid code once and rejects reuse', async () => {
    const email = 'single-use@codeverse.test';
    await issueEmailOtp(email);
    const code = deliveredCodes[0];

    await verifyEmailOtp(email, code);
    await assert.rejects(verifyEmailOtp(email, code), expectAppError('OTP_ALREADY_USED'));
    assert.equal((await EmailOtp.findOne({ email }))?.status, 'used');
  });

  it('reserves the resend cooldown atomically across concurrent requests', async () => {
    const email = 'concurrent-requests@codeverse.test';
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => issueEmailOtp(email))
    );

    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected').length, 4);
    assert.equal(deliveredCodes.length, 1);
    assert.equal(await EmailOtp.countDocuments({ email, status: 'active' }), 1);
  });
});
