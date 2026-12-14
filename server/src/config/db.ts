import mongoose from 'mongoose';
import dns from 'dns';
import { env } from './env';
import { User } from '../models/User';

export type DbStatus = 'disconnected' | 'connected' | 'connecting' | 'disconnecting' | 'unknown';

const STATUS_MAP: Record<number, DbStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Local dev stand-in, used ONLY when ALLOW_LOCAL_FALLBACK=true.
 * Switching databases must always be a deliberate, logged decision: an
 * unreachable Atlas cluster must never look like a healthy server.
 */
const DEV_FALLBACK_URI = 'mongodb://127.0.0.1:27017/codeverse';

/** Backfills accounts predating explicit email verification as verified. */
export const migrateLegacyEmailVerification = async (): Promise<number> => {
  const migration = await User.updateMany(
    { emailVerified: { $exists: false } },
    { $set: { emailVerified: true } }
  );
  return migration.modifiedCount;
};

/**
 * Connects to MongoDB. Throws on failure so the entrypoint can exit instead of
 * serving requests with no database. The local fallback is opt-in through
 * ALLOW_LOCAL_FALLBACK and is refused entirely in production.
 */
export const connectDB = async (): Promise<void> => {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  } catch {
    // Non-fatal: some environments forbid changing DNS servers.
  }

  mongoose.set('strictQuery', true);

  const options = {
    serverSelectionTimeoutMS: 10_000,
    connectTimeoutMS: 10_000,
  };

  try {
    await mongoose.connect(env.mongoUri, options);
  } catch (error) {
    if (!env.allowLocalFallback) throw error;

    console.warn(
      `[Database] Primary connection failed (${(error as Error).message}). ` +
        `ALLOW_LOCAL_FALLBACK is set, so this development process is using local ` +
        `${DEV_FALLBACK_URI} instead of the configured database.`
    );
    await mongoose.connect(DEV_FALLBACK_URI, options);
  }

  const migratedAccounts = await migrateLegacyEmailVerification();
  if (migratedAccounts > 0) {
    console.info(`[Database] Marked ${migratedAccounts} legacy accounts as verified.`);
  }

  console.log(`[Database] MongoDB connection established (database "${getDbName()}").`);
};

/** Name of the database this process is actually attached to. */
export const getDbName = (): string => mongoose.connection.db?.databaseName ?? 'unknown';

export const getDbStatus = (): DbStatus => STATUS_MAP[mongoose.connection.readyState] ?? 'unknown';

export const isDbConnected = (): boolean => mongoose.connection.readyState === 1;

export const disconnectDB = async (): Promise<void> => {
  await mongoose.connection.close();
};
