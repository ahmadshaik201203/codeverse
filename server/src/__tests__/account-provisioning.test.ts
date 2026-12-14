/**
 * Firebase → MongoDB account provisioning tests.
 *
 * Mocked boundary: `verifyFirebaseIdToken` is not exercised here. The service is
 * fed the exact object a successfully verified token produces, which is what lets
 * these tests cover ownership, linking and concurrency rules deterministically
 * without Firebase credentials. Token *rejection* is still tested against the
 * real Admin SDK verifier through the HTTP API at the bottom of this file.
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
import { migrateLegacyEmailVerification } from '../config/db';
import { resetRateLimits } from '../middleware/rateLimit';
import { resolveFirebaseAccount } from '../services/firebaseAccount';
import type { VerifiedFirebaseUser } from '../services/firebaseIdToken';

const DEFAULT_TEST_URI = 'mongodb://127.0.0.1:27017/codeverse_provisioning_test';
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

const identity = (overrides: Partial<VerifiedFirebaseUser> = {}): VerifiedFirebaseUser => ({
  uid: 'firebase-uid-default',
  email: 'student@codeverse.test',
  emailVerified: false,
  displayName: null,
  photoUrl: null,
  signInProvider: 'password',
  phoneNumber: null,
  ...overrides,
});

const api = async (
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: { 'Content-Type': 'application/json' },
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

const countUsers = (filter: Record<string, unknown> = {}): Promise<number> =>
  User.countDocuments(filter);

describe('Firebase account provisioning', () => {
  before(async () => {
    await mongoose.connect(TEST_URI);
    console.log(`[tests] isolated database: ${TEST_DB_NAME}`);

    // Unique indexes on firebaseUid and email are part of the guarantee being
    // tested, so they must exist before any write.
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
    // deleteMany keeps the indexes built in before(); dropping the database
    // would remove them and concurrent-write tests would stop meaning anything.
    await User.deleteMany({});
  });

  it('creates exactly one minimal student account for a new email/password user', async () => {
    const result = await resolveFirebaseAccount(
      identity({ uid: 'pw-new', email: 'pw-new@codeverse.test', signInProvider: 'password' })
    );

    assert.equal(result.created, true);
    assert.equal(await countUsers(), 1);

    const user = result.user;
    assert.equal(user.email, 'pw-new@codeverse.test');
    assert.equal(user.firebaseUid, 'pw-new');
    assert.equal(user.role, 'student');
    assert.equal(user.authProvider, 'local');
    assert.equal(user.emailVerified, false);
    assert.equal(user.preferredLanguage, 'English');
    assert.equal(user.onboarded, false);
    assert.equal(user.password ?? '', '');
  });

  it('does not invent XP, badges, streaks, skills, projects or portfolio data', async () => {
    const { user } = await resolveFirebaseAccount(
      identity({ uid: 'pw-empty', email: 'pw-empty@codeverse.test' })
    );

    assert.equal(user.xp, 0);
    assert.equal(user.level, 1);
    assert.equal(user.streak, 0);
    assert.deepEqual(user.badges, []);
    assert.deepEqual(user.skills, []);
    assert.deepEqual(user.completedProjects, []);
    assert.equal(user.careerGoal ?? '', '');
    assert.equal(user.experienceLevel ?? '', '');
    assert.deepEqual(user.knownTechnologies ?? [], []);
    assert.equal(user.bio ?? '', '');
    assert.equal(user.githubUrl ?? '', '');
    assert.equal(user.portfolioWebsite ?? '', '');
    assert.equal(user.college, '');
    assert.equal(user.department, '');
    assert.equal(user.year, '');
  });

  it('creates the same minimal account for a new Google user', async () => {
    const result = await resolveFirebaseAccount(
      identity({
        uid: 'google-new',
        email: 'google-new@codeverse.test',
        emailVerified: true,
        displayName: 'Ada Lovelace',
        signInProvider: 'google.com',
      })
    );

    assert.equal(result.created, true);
    assert.equal(result.user.role, 'student');
    assert.equal(result.user.authProvider, 'google');
    assert.equal(result.user.emailVerified, true);
    assert.equal(result.user.fullName, 'Ada Lovelace');
    assert.equal(await countUsers(), 1);
  });

  it('reuses the existing account when the Firebase UID matches', async () => {
    const first = await resolveFirebaseAccount(
      identity({ uid: 'uid-reuse', email: 'reuse@codeverse.test' })
    );
    const second = await resolveFirebaseAccount(
      identity({ uid: 'uid-reuse', email: 'reuse@codeverse.test', emailVerified: true })
    );

    assert.equal(first.created, true);
    assert.equal(second.created, false);
    assert.equal(String(second.user._id), String(first.user._id));
    assert.equal(await countUsers(), 1);
  });

  it('links a verified email to an existing account without overwriting its data', async () => {
    const existing = await User.create({
      fullName: 'Existing Student',
      email: 'existing@codeverse.test',
      password: 'Existing#Pass2026',
      college: 'Existing College',
      xp: 42,
      level: 3,
      streak: 7,
      onboarded: true,
      careerGoal: 'Backend engineer',
    });

    const result = await resolveFirebaseAccount(
      identity({
        uid: 'link-verified',
        email: 'existing@codeverse.test',
        emailVerified: true,
        signInProvider: 'google.com',
      })
    );

    assert.equal(result.created, false);
    assert.equal(String(result.user._id), String(existing._id));
    assert.equal(result.user.firebaseUid, 'link-verified');
    assert.equal(result.user.xp, 42);
    assert.equal(result.user.level, 3);
    assert.equal(result.user.streak, 7);
    assert.equal(result.user.fullName, 'Existing Student');
    assert.equal(result.user.college, 'Existing College');
    assert.equal(result.user.careerGoal, 'Backend engineer');
    assert.equal(result.user.password ?? '', '');
    assert.equal(result.user.authVersion, 1);
    assert.equal(await countUsers(), 1);
  });

  it('refuses to link an unverified email to an existing account', async () => {
    await User.create({
      fullName: 'Protected Student',
      email: 'protected@codeverse.test',
      password: 'Protected#Pass2026',
      college: 'Test College',
    });

    await assert.rejects(
      () =>
        resolveFirebaseAccount(
          identity({
            uid: 'attacker-uid',
            email: 'protected@codeverse.test',
            emailVerified: false,
          })
        ),
      (error: unknown) => {
        const shaped = error as { status?: number; code?: string };
        assert.equal(shaped.status, 403);
        assert.equal(shaped.code, 'EMAIL_NOT_VERIFIED');
        return true;
      }
    );

    const stored = await User.findOne({ email: 'protected@codeverse.test' });
    assert.equal(stored?.firebaseUid ?? undefined, undefined);
    assert.equal(await countUsers(), 1);
  });

  it('refuses to merge an account already linked to another Firebase UID', async () => {
    await User.create({
      fullName: 'Owned Account',
      email: 'owned@codeverse.test',
      firebaseUid: 'original-uid',
      preferredLanguage: 'English',
    });

    await assert.rejects(
      () =>
        resolveFirebaseAccount(
          identity({ uid: 'second-uid', email: 'owned@codeverse.test', emailVerified: true })
        ),
      (error: unknown) => {
        const shaped = error as { status?: number; code?: string };
        assert.equal(shaped.status, 409);
        assert.equal(shaped.code, 'ACCOUNT_EMAIL_CONFLICT');
        return true;
      }
    );

    const stored = await User.findOne({ email: 'owned@codeverse.test' });
    assert.equal(stored?.firebaseUid, 'original-uid');
    assert.equal(await countUsers(), 1);
  });

  it('updates a linked account email only from the same verified Firebase UID', async () => {
    const account = await User.create({
      fullName: 'Linked User',
      email: 'old-address@codeverse.test',
      firebaseUid: 'email-change-uid',
      emailVerified: true,
      college: 'Preserved College',
    });

    await assert.rejects(
      () =>
        resolveFirebaseAccount(
          identity({
            uid: 'email-change-uid',
            email: 'new-address@codeverse.test',
            emailVerified: false,
          })
        ),
      (error: unknown) => {
        const shaped = error as { status?: number; code?: string };
        assert.equal(shaped.status, 409);
        assert.equal(shaped.code, 'FIREBASE_EMAIL_MISMATCH');
        return true;
      }
    );
    assert.equal((await User.findById(account._id))?.email, 'old-address@codeverse.test');

    const updated = await resolveFirebaseAccount(
      identity({
        uid: 'email-change-uid',
        email: 'new-address@codeverse.test',
        emailVerified: true,
      })
    );

    assert.equal(updated.user.email, 'new-address@codeverse.test');
    assert.equal(updated.user.college, 'Preserved College');
    assert.equal(await User.countDocuments(), 1);
  });

  it('is idempotent for repeated requests', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await resolveFirebaseAccount(
        identity({ uid: 'uid-repeat', email: 'repeat@codeverse.test' })
      );
    }

    assert.equal(await countUsers({ firebaseUid: 'uid-repeat' }), 1);
    assert.equal(await countUsers(), 1);
  });

  it('does not create duplicates under concurrent signup requests', async () => {
    const payload = identity({ uid: 'uid-concurrent', email: 'concurrent@codeverse.test' });

    const results = await Promise.all(
      Array.from({ length: 5 }, () => resolveFirebaseAccount(payload))
    );

    assert.equal(await countUsers({ email: 'concurrent@codeverse.test' }), 1);
    assert.equal(await countUsers(), 1);

    const ids = new Set(results.map((result) => String(result.user._id)));
    assert.equal(ids.size, 1, 'every concurrent caller must receive the same account');
  });

  it('backfills only accounts that predate the explicit verification field', async () => {
    const legacy = await User.create({
      fullName: 'Legacy Student',
      email: 'legacy-migration@codeverse.test',
      preferredLanguage: 'English',
    });
    const unverified = await resolveFirebaseAccount(
      identity({ uid: 'new-unverified', email: 'new-unverified@codeverse.test' })
    );

    assert.equal(legacy.emailVerified, undefined);
    assert.equal(await migrateLegacyEmailVerification(), 1);
    assert.equal((await User.findById(legacy._id))?.emailVerified, true);
    assert.equal((await User.findById(unverified.user._id))?.emailVerified, false);
  });

  it('ignores any role or progress supplied alongside the identity', async () => {
    const hostile = {
      ...identity({ uid: 'uid-role', email: 'role@codeverse.test' }),
      role: 'admin',
      xp: 9999,
      level: 99,
      badges: [{ id: 'fake', name: 'Fake', icon: 'Award', description: '', unlockedAt: new Date() }],
    } as unknown as VerifiedFirebaseUser;

    const { user } = await resolveFirebaseAccount(hostile);

    assert.equal(user.role, 'student');
    assert.equal(user.xp, 0);
    assert.equal(user.level, 1);
    assert.deepEqual(user.badges, []);
  });

  it('never changes an existing admin role', async () => {
    const admin = await User.create({
      fullName: 'Existing Admin',
      email: 'admin@codeverse.test',
      password: 'Admin#Pass2026',
      role: 'admin',
      preferredLanguage: 'English',
    });

    const linked = await resolveFirebaseAccount(
      identity({ uid: 'admin-uid', email: 'admin@codeverse.test', emailVerified: true })
    );
    assert.equal(linked.user.role, 'admin');
    assert.equal(String(linked.user._id), String(admin._id));

    const again = await resolveFirebaseAccount(
      identity({ uid: 'admin-uid', email: 'admin@codeverse.test', emailVerified: true })
    );
    assert.equal(again.user.role, 'admin');
    assert.equal(await countUsers(), 1);
  });

  it('rejects an invalid Firebase token without provisioning anything', async () => {
    const forged =
      `${Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'fake' })).toString('base64url')}.` +
      `${Buffer.from(
        JSON.stringify({
          iss: 'https://securetoken.google.com/codeverse-ffed1',
          aud: 'codeverse-ffed1',
          sub: 'forged-subject',
          exp: Math.floor(Date.now() / 1000) + 3600,
          iat: Math.floor(Date.now() / 1000),
          email: 'forged@codeverse.test',
          email_verified: true,
        })
      ).toString('base64url')}.forgedsignature`;

    const response = await api('/api/auth/session', {
      method: 'POST',
      body: { idToken: forged },
    });

    assert.equal(response.status, 401);
    assert.equal(errorCode(response.body), 'INVALID_TOKEN');
    assert.equal(await countUsers(), 0);
  });

  it('does not provision on unauthenticated or malformed requests', async () => {
    const noToken = await api('/api/auth/me');
    assert.equal(noToken.status, 401);

    const emptyBody = await api('/api/auth/session', { method: 'POST', body: {} });
    assert.equal(emptyBody.status, 422);

    assert.equal(await countUsers(), 0);
  });
});
