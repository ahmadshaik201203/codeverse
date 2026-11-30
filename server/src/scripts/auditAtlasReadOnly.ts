import dns from 'dns';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';

/**
 * Phase 6 read-only Atlas audit.
 *
 * READ-ONLY BY CONSTRUCTION: this script only calls listCollections,
 * countDocuments, find and findOne. There is no insert/update/delete/aggregate
 * with $out or $merge anywhere in it, so it cannot change the database.
 *
 * Usage (never pass the URI on the command line):
 *   npx ts-node src/scripts/auditAtlasReadOnly.ts [email]
 */

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Some machines resolve through a local stub that refuses SRV queries, which
// breaks `mongodb+srv://` URLs. Same override as config/db.ts.
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Non-fatal.
}

/** Collections the brief asks about, mapped to their real names. */
const REQUIRED_COLLECTIONS = [
  'users',
  'domains',
  'projects',
  'blueprints',
  'enrollments',
  'userbookmarks',
  'userresourceprogresses',
  'xpevents',
  'activities',
];

const PLACEHOLDER_FIELDS: Array<{ field: 'college' | 'department' | 'year'; value: string }> = [
  { field: 'college', value: 'Engineering College' },
  { field: 'department', value: 'Computer Science' },
  { field: 'year', value: '1st Year' },
];

const redact = (message: string): string =>
  String(message).replace(/mongodb(\+srv)?:\/\/[^@\s]*@/gi, 'mongodb+srv://***@');

const main = async (): Promise<void> => {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    console.error('MONGODB_URI is not set; nothing to audit.');
    process.exit(1);
  }

  const targetEmail = (process.argv[2] || 'learn.browse.2026@codeverse.test').trim().toLowerCase();

  const connection = await mongoose
    .createConnection(uri, { serverSelectionTimeoutMS: 15_000, connectTimeoutMS: 15_000 })
    .asPromise();
  const db = connection.db;
  if (!db) throw new Error('Connection established without a database handle.');
  const dbName = db.databaseName;

  console.log(`[Audit] databaseName: ${dbName}`);
  if (dbName !== 'codeverse') {
    console.log(`[Audit] WARNING: expected "codeverse", connected to "${dbName}".`);
  }

  console.log('\n[Audit] collection counts (read-only)');
  const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
  for (const name of REQUIRED_COLLECTIONS) {
    if (!existing.has(name)) {
      console.log(`  ${name}: ABSENT (0)`);
      continue;
    }
    console.log(`  ${name}: ${await db.collection(name).countDocuments()}`);
  }

  console.log('\n[Audit] other collections present');
  for (const name of [...existing].sort()) {
    if (!REQUIRED_COLLECTIONS.includes(name)) {
      console.log(`  ${name}: ${await db.collection(name).countDocuments()}`);
    }
  }

  console.log(`\n[Audit] test account: ${targetEmail}`);
  const user = await db.collection('users').findOne(
    { email: targetEmail },
    {
      projection: {
        email: 1,
        username: 1,
        role: 1,
        college: 1,
        department: 1,
        year: 1,
        xp: 1,
        level: 1,
        bio: 1,
        fullName: 1,
      },
    }
  );

  if (!user) {
    console.log('  NOT FOUND');
  } else {
    console.log(`  _id: ${String(user._id)}`);
    console.log(`  username: ${user.username ?? '(none)'}`);
    console.log(`  role: ${user.role ?? '(none)'}  xp: ${user.xp ?? 0}  level: ${user.level ?? 0}`);
    console.log(
      `  profile: college=${JSON.stringify(user.college ?? null)} ` +
        `department=${JSON.stringify(user.department ?? null)} year=${JSON.stringify(user.year ?? null)}`
    );

    for (const collection of ['blueprints', 'enrollments']) {
      if (!existing.has(collection)) {
        console.log(`  ${collection}: ABSENT (0)`);
        continue;
      }
      const rows = await db
        .collection(collection)
        .find({ userId: user._id }, { projection: { projectId: 1, createdAt: 1, updatedAt: 1 } })
        .toArray();
      console.log(`  ${collection} owned: ${rows.length}`);
      for (const row of rows) {
        console.log(
          `    projectId=${String(row.projectId)} createdAt=${row.createdAt ? new Date(row.createdAt).toISOString() : '(none)'}`
        );
      }
    }
  }

  console.log('\n[Audit] placeholder profile values (read-only; these may be real learner entries)');
  for (const { field, value } of PLACEHOLDER_FIELDS) {
    const match = { [field]: value };
    const total = await db.collection('users').countDocuments(match);
    console.log(`  ${field} === ${JSON.stringify(value)}: ${total} user(s)`);
    if (total > 0) {
      const rows = await db
        .collection('users')
        .find(match, { projection: { email: 1, username: 1 } })
        .limit(20)
        .toArray();
      for (const row of rows) {
        console.log(`    ${String(row.email)} (username: ${String(row.username)})`);
      }
    }
  }

  await connection.close();
};

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[Audit] Failed: ${redact(message)}`);
  process.exit(1);
});
