import { User, IUser } from '../models/User';
import { AppError } from '../middleware/error';
import type { VerifiedFirebaseUser } from './firebaseIdToken';

export interface ProvisionedAccount {
  user: IUser;
  /** True only when this call created the MongoDB document. */
  created: boolean;
}

const normalizeEmail = (value: string | null): string =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const authProviderFor = (signInProvider: string): 'local' | 'google' | 'phone' => {
  if (signInProvider === 'google.com' || signInProvider === 'google') return 'google';
  if (signInProvider === 'phone') return 'phone';
  return 'local';
};

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  ((error as { code?: unknown }).code === 11000 ||
    (error as { code?: unknown }).code === 11001);

/**
 * An existing account belongs to a different Firebase identity. We refuse rather
 * than merge: merging accounts silently is how ownership bugs become security
 * incidents.
 */
const emailConflict = (email: string): AppError =>
  new AppError(
    409,
    'ACCOUNT_EMAIL_CONFLICT',
    `A CodeVerse account already exists for ${email} and is linked to a different sign-in identity. ` +
      'Sign in with the method used to create it, or ask an administrator to resolve the link.'
  );

const notVerified = (): AppError =>
  new AppError(
    403,
    'EMAIL_NOT_VERIFIED',
    'This email already belongs to a CodeVerse account. Verify your email with your sign-in provider before it can be linked.'
  );

/** Fields written when a new minimal student account is created. */
const minimalAccount = (verified: VerifiedFirebaseUser, email: string) => ({
  fullName: verified.displayName?.trim() || email.split('@')[0],
  email,
  firebaseUid: verified.uid,
  authProvider: authProviderFor(verified.signInProvider),
  preferredLanguage: 'English',
  // Deliberately empty: onboarding answers are the user's to supply.
  college: '',
  department: '',
  year: '',
  onboarded: false,
  // xp / level / streak / badges / skills / completedProjects / role are left
  // to schema defaults (0 / 1 / 0 / [] / [] / [] / 'student'). No fake progress.
});

/**
 * Resolves a verified Firebase identity to a CodeVerse account, creating a
 * minimal student account when none exists.
 *
 * Rules, in order:
 *  1. A verified Firebase UID always wins — it is the only durable link.
 *  2. Otherwise an email match is allowed only when Firebase reports the email
 *     as verified, so an unverified sign-up cannot claim an existing account.
 *  3. An existing account whose `firebaseUid` belongs to another identity is a
 *     conflict, never a merge.
 *  4. Concurrent requests are made safe by the unique indexes on `firebaseUid`
 *     and `email`: the loser of a race re-reads and returns the winner's row.
 *
 * Roles are never read from the token or the request body, only from the stored
 * document (or the schema default on creation).
 */
export const resolveFirebaseAccount = async (
  verified: VerifiedFirebaseUser
): Promise<ProvisionedAccount> => {
  const uid = typeof verified.uid === 'string' ? verified.uid.trim() : '';
  if (!uid) {
    throw new AppError(401, 'INVALID_TOKEN', 'Authentication token is missing a subject.');
  }

  // 1. Durable identity match.
  const byUid = await User.findOne({ firebaseUid: uid });
  if (byUid) return { user: byUid, created: false };

  const email = normalizeEmail(verified.email);
  if (!email) {
    throw new AppError(
      422,
      'EMAIL_REQUIRED',
      'This account does not expose an email address, so a CodeVerse account cannot be created.'
    );
  }

  // 2. Email match, only with a verified claim.
  const byEmail = await User.findOne({ email });

  if (byEmail) {
    // A concurrent first sign-in can win the insert between our UID lookup and
    // this email lookup. That row already carries this exact UID, which is a
    // stronger proof of ownership than the email claim, so return it before
    // applying the unverified-email rule.
    if (byEmail.firebaseUid === uid) return { user: byEmail, created: false };

    if (!verified.emailVerified) throw notVerified();

    if (byEmail.firebaseUid && byEmail.firebaseUid !== uid) throw emailConflict(email);

    if (!byEmail.firebaseUid) {
      // Link only if the document is still unlinked; guards a concurrent link.
      const linked = await User.findOneAndUpdate(
        { _id: byEmail._id, firebaseUid: { $exists: false } },
        { $set: { firebaseUid: uid } },
        { new: true }
      );

      if (linked) return { user: linked, created: false };

      const current = await User.findById(byEmail._id);
      if (current?.firebaseUid === uid) return { user: current, created: false };
      throw emailConflict(email);
    }

    return { user: byEmail, created: false };
  }

  // 3. Create the minimal account. Unique indexes make this idempotent.
  try {
    const created = await User.create(minimalAccount(verified, email));
    return { user: created, created: true };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    const raced = await User.findOne({ $or: [{ firebaseUid: uid }, { email }] });
    if (!raced) {
      throw new AppError(
        409,
        'ACCOUNT_PROVISIONING_CONFLICT',
        'Account creation conflicted with a concurrent request. Please try signing in again.'
      );
    }

    if (raced.firebaseUid === uid) return { user: raced, created: false };
    if (!raced.firebaseUid && verified.emailVerified) {
      const linked = await User.findOneAndUpdate(
        { _id: raced._id, firebaseUid: { $exists: false } },
        { $set: { firebaseUid: uid } },
        { new: true }
      );
      if (linked) return { user: linked, created: false };
      throw emailConflict(email);
    }

    throw emailConflict(email);
  }
};

/**
 * Logs the provisioning outcome without any token, secret or full user agent.
 * Email is included only as a boolean match, never in full.
 */
export const logProvisioning = (
  outcome: ProvisionedAccount,
  signInProvider: string
): void => {
  console.info(
    JSON.stringify({
      level: 'info',
      scope: 'firebase-account-provisioning',
      provider: signInProvider,
      userId: String(outcome.user._id),
      created: outcome.created,
      role: outcome.user.role,
    })
  );
};
