import { Request, Response, NextFunction } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { User, IUser } from '../models/User';
import { AuthRequest, normalizeRole } from '../middleware/auth';
import { AppError } from '../middleware/error';
import { env } from '../config/env';
import { checkPasswordStrength } from '../utils/securityUtils';
import { verifyFirebaseIdToken } from '../services/firebaseIdToken';
import { resolveFirebaseAccount, logProvisioning } from '../services/firebaseAccount';
import { issueEmailOtp, verifyEmailOtp } from '../services/emailOtp';

const generateToken = (user: IUser): string => {
  return jwt.sign(
    {
      id: String(user._id),
      email: user.email,
      role: normalizeRole(user.role),
      version: user.authVersion ?? 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'] }
  );
};

const publicUser = (user: IUser): Record<string, unknown> => {
  const object = user.toObject() as Record<string, unknown>;
  delete object.password;
  return object;
};

interface RegisterBody {
  fullName: string;
  email: string;
  password: string;
  college: string;
  department: string;
  year: string;
  preferredLanguage?: string;
}

export const isLegacyPasswordAuthEnabled = (production: boolean, configured: boolean): boolean =>
  !production && configured;

const requireLegacyPasswordAuth = (): void => {
  if (!isLegacyPasswordAuthEnabled(env.isProduction, env.legacyPasswordAuth)) {
    throw new AppError(404, 'AUTH_METHOD_DISABLED', 'Password API authentication is disabled.');
  }
};

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    requireLegacyPasswordAuth();

    const { fullName, email, password, college, department, year, preferredLanguage } =
      req.body as RegisterBody;

    const passwordCheck = checkPasswordStrength(password, email);
    if (!passwordCheck.ok) {
      throw new AppError(422, 'WEAK_PASSWORD', passwordCheck.message ?? 'Password is too weak.');
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists.');
    }

    const user = await User.create({
      fullName,
      email,
      password,
      college,
      department,
      year,
      preferredLanguage: preferredLanguage || 'English',
      emailVerified: true,
    });

    res.status(201).json({
      message: 'Registration successful',
      token: generateToken(user),
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    requireLegacyPasswordAuth();

    const { email, password } = req.body as { email: string; password: string };

    const user = await User.findOne({ email });

    // Same response for unknown email and wrong password: no account enumeration.
    if (!user || !user.password) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    res.json({
      message: 'Login successful',
      token: generateToken(user),
      user: publicUser(user),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Exchanges a provider ID token for a CodeVerse session.
 * Identity comes exclusively from the cryptographically verified token; any
 * email/fullName the client sends in the body is ignored by the validator.
 */
export const googleAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { idToken } = req.body as { idToken: string };
    const verified = await verifyFirebaseIdToken(idToken);

    const isPhone = verified.signInProvider === 'phone';
    const derivedEmail =
      verified.email ??
      (verified.phoneNumber
        ? `${verified.phoneNumber.replace(/[^0-9]/g, '')}@phone.codeverse.local`
        : null);

    if (!derivedEmail) {
      throw new AppError(
        422,
        'EMAIL_REQUIRED',
        'This account does not expose an email address. Sign in with email and password instead.'
      );
    }

    if (!isPhone && !verified.emailVerified) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Your provider account email is not verified. Verify it and try again.'
      );
    }

    // One provisioning path for every Firebase provider. A phone number is
    // verified by Firebase and its synthetic email is generated here, so it can
    // safely be treated as a verified identity.
    const account = await resolveFirebaseAccount({
      ...verified,
      email: derivedEmail,
      emailVerified: isPhone ? true : verified.emailVerified,
    });

    if (account.created) logProvisioning(account, verified.signInProvider);

    res.json({
      message: 'Authentication successful',
      token: generateToken(account.user),
      user: publicUser(account.user),
      isNewUser: account.created,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Establishes the CodeVerse side of a Firebase session: verifies the ID token,
 * provisions a minimal account when needed, and returns the stored user.
 *
 * The client calls this before treating a sign-in as successful, so a
 * provisioning failure never looks like a logged-in session.
 */
export const firebaseSession = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { idToken } = req.body as { idToken: string };
    const verified = await verifyFirebaseIdToken(idToken);
    const account = await resolveFirebaseAccount(verified);

    if (account.created) logProvisioning(account, verified.signInProvider);

    res.json({
      message: 'Authentication successful',
      user: publicUser(account.user),
      isNewUser: account.created,
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user?.id) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }

    const user = await User.findById(req.user.id).select('-password');

    if (!user) {
      throw new AppError(404, 'NOT_FOUND', 'User not found.');
    }

    res.json({ user });
  } catch (error) {
    next(error);
  }
};

/** Academic years a learner may pick. An empty string means "not provided". */
const PROFILE_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'] as const;

const PROFILE_TEXT_LIMITS = {
  fullName: { min: 2, max: 120 },
  college: { min: 0, max: 160 },
  department: { min: 0, max: 120 },
  year: { min: 0, max: 20 },
  bio: { min: 0, max: 600 },
} as const;

const PROFILE_URL_FIELDS = ['githubUrl', 'linkedinUrl', 'portfolioWebsite'] as const;
const PROFILE_URL_MAX = 300;

const isHttpUrl = (value: string): boolean => {
  if (value === '') return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * PATCH /api/auth/me — edits the signed-in learner's own profile.
 *
 * Only the allowlisted presentation fields can change. `$set` is built from that
 * allowlist, so role, XP, badges, email, `firebaseUid` and ownership fields can
 * never be written here, and the query is scoped to the authenticated user.
 * An empty string is a real value: it clears a field back to "not provided".
 */
export const updateProfile = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user?.id) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: Record<string, string> = {};

    for (const [field, limits] of Object.entries(PROFILE_TEXT_LIMITS)) {
      const raw = body[field];
      if (raw === undefined) continue;

      if (typeof raw !== 'string') {
        throw new AppError(422, 'VALIDATION_ERROR', `${field} must be text.`);
      }

      const value = raw.trim();

      if (field === 'year' && value !== '' && !PROFILE_YEARS.includes(value as never)) {
        throw new AppError(
          422,
          'VALIDATION_ERROR',
          `year must be empty or one of: ${PROFILE_YEARS.join(', ')}.`
        );
      }

      if (value.length < limits.min || value.length > limits.max) {
        throw new AppError(
          422,
          'VALIDATION_ERROR',
          `${field} must be between ${limits.min} and ${limits.max} characters.`
        );
      }

      patch[field] = value;
    }

    for (const field of PROFILE_URL_FIELDS) {
      const raw = body[field];
      if (raw === undefined) continue;

      if (typeof raw !== 'string') {
        throw new AppError(422, 'VALIDATION_ERROR', `${field} must be text.`);
      }

      const value = raw.trim();

      if (value.length > PROFILE_URL_MAX) {
        throw new AppError(422, 'VALIDATION_ERROR', `${field} must be at most ${PROFILE_URL_MAX} characters.`);
      }

      if (!isHttpUrl(value)) {
        throw new AppError(422, 'VALIDATION_ERROR', `${field} must be an http(s) URL.`);
      }

      patch[field] = value;
    }

    if (Object.keys(patch).length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'No editable profile fields were supplied.');
    }

    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { $set: patch },
      { new: true, runValidators: true }
    )
      .select('-password')
      .exec();

    if (!updated) {
      throw new AppError(404, 'NOT_FOUND', 'User not found.');
    }

    res.json({ message: 'Profile updated', user: publicUser(updated) });
  } catch (error) {
    next(error);
  }
};

export const onboard = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user?.id) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }

    const { careerGoal, experienceLevel, knownTechnologies, learningLanguage } = req.body as {
      careerGoal: string;
      experienceLevel: 'Beginner' | 'Intermediate' | 'Advanced';
      knownTechnologies?: string[];
      learningLanguage?: string;
    };

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        careerGoal,
        experienceLevel,
        knownTechnologies: knownTechnologies ?? [],
        ...(learningLanguage ? { learningLanguage } : {}),
        onboarded: true,
      },
      { new: true, runValidators: true }
    ).select('-password');

    if (!updatedUser) {
      throw new AppError(404, 'NOT_FOUND', 'User not found.');
    }

    res.json({
      message: 'Onboarding completed successfully',
      user: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};


const otpAccount = async (req: AuthRequest): Promise<IUser> => {
  const { id, firebaseUid, firebaseEmail } = req.user ?? {};
  if (!id || !firebaseUid || !firebaseEmail) {
    throw new AppError(403, 'FIREBASE_ACCOUNT_REQUIRED', 'Sign in with the Firebase account being verified.');
  }

  const user = await User.findOne({ _id: id, firebaseUid });
  if (!user || user.email.toLowerCase() !== firebaseEmail.toLowerCase()) {
    throw new AppError(403, 'ACCOUNT_IDENTITY_MISMATCH', 'The signed in identity does not match this account.');
  }
  if (user.emailVerified !== false) {
    throw new AppError(409, 'EMAIL_ALREADY_VERIFIED', 'This account email is already verified.');
  }

  return user;
};

/** Sends a code only to the email stored on the token's matching Firebase account. */
export const emailOtpRequest = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await otpAccount(req);
    const retryAfterSeconds = await issueEmailOtp(user.email);
    res.json({ message: 'A verification code has been sent.', retryAfterSeconds });
  } catch (error) {
    next(error);
  }
};

/** Marks only the signed-in Firebase UID's stored account verified after a correct code. */
export const emailOtpVerify = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { code } = req.body as { code: string };
    const user = await otpAccount(req);
    await verifyEmailOtp(user.email, code);

    const verifiedUser = await User.findOneAndUpdate(
      { _id: user._id, firebaseUid: req.user?.firebaseUid, email: user.email, emailVerified: false },
      { $set: { emailVerified: true } },
      { new: true, runValidators: true }
    );
    if (!verifiedUser) {
      throw new AppError(409, 'ACCOUNT_IDENTITY_MISMATCH', 'The account changed during verification. Request a new code.');
    }

    res.json({ message: 'Email verified.', user: publicUser(verifiedUser), isNewUser: false });
  } catch (error) {
    next(error);
  }
};
