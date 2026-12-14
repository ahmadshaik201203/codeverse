import crypto from 'crypto';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { EmailOtp, IEmailOtp } from '../models/EmailOtp';
import { EmailOtpCooldown } from '../models/EmailOtpCooldown';
import { AppError } from '../middleware/error';

type Sender = (to: string, code: string) => Promise<void>;

const hashCode = (email: string, code: string): string =>
  crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${email.toLowerCase()}:${code}`)
    .digest('hex');

const generateCode = (): string => crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');

interface CooldownReservation {
  id: Types.ObjectId;
  previousNextAllowedAt: Date | null;
  nextAllowedAt: Date;
}

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: unknown }).code === 11000;

const cooldownError = (retryAfterSeconds: number): AppError =>
  new AppError(
    429,
    'OTP_COOLDOWN',
    `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
    { retryAfterSeconds }
  );

const throwActiveCooldown = async (email: string): Promise<never> => {
  const active = await EmailOtpCooldown.findOne({ email });
  const remainingMs = active ? active.nextAllowedAt.getTime() - Date.now() : 0;
  throw cooldownError(Math.max(1, Math.ceil(remainingMs / 1000)));
};

const reserveCooldown = async (email: string): Promise<CooldownReservation> => {
  const now = new Date();
  const current = await EmailOtpCooldown.findOne({ email });
  if (current && current.nextAllowedAt.getTime() > now.getTime()) {
    throw cooldownError(Math.ceil((current.nextAllowedAt.getTime() - now.getTime()) / 1000));
  }

  const nextAllowedAt = new Date(now.getTime() + env.otpCooldownSeconds * 1000);
  const filter = current
    ? { _id: current._id, nextAllowedAt: current.nextAllowedAt }
    : { email, nextAllowedAt: { $exists: false } };

  try {
    const reservation = await EmailOtpCooldown.findOneAndUpdate(
      filter,
      {
        $set: {
          email,
          nextAllowedAt,
          purgeAt: new Date(nextAllowedAt.getTime() + 24 * 60 * 60 * 1000),
        },
      },
      { new: true, upsert: !current }
    );
    if (!reservation) return await throwActiveCooldown(email);

    return {
      id: reservation._id,
      previousNextAllowedAt: current?.nextAllowedAt ?? null,
      nextAllowedAt,
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) await throwActiveCooldown(email);
    throw error;
  }
};

const releaseCooldown = async (email: string, reservation: CooldownReservation): Promise<void> => {
  if (reservation.previousNextAllowedAt) {
    await EmailOtpCooldown.updateOne(
      { _id: reservation.id, nextAllowedAt: reservation.nextAllowedAt },
      {
        $set: {
          nextAllowedAt: reservation.previousNextAllowedAt,
          purgeAt: new Date(reservation.previousNextAllowedAt.getTime() + 24 * 60 * 60 * 1000),
        },
      }
    );
    return;
  }

  await EmailOtpCooldown.deleteOne({
    _id: reservation.id,
    email,
    nextAllowedAt: reservation.nextAllowedAt,
  });
};

/** Sends mail through Resend's HTTP API. The key stays on the server. */
const sendViaResend: Sender = async (to, code) => {
  if (!env.resendApiKey) {
    throw new AppError(503, 'EMAIL_NOT_CONFIGURED', 'Email verification is not configured.');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `CodeVerse <${env.resendFromEmail}>`,
      to: [to],
      subject: 'Your CodeVerse verification code',
      text: `Your CodeVerse verification code is ${code}. It expires in ${env.otpTtlMinutes} minutes. If you did not request this, you can ignore this email.`,
    }),
  });
  if (!response.ok) {
    // Log the status only; the response body can echo account details.
    console.error(`[EmailOTP] Resend responded with HTTP ${response.status}`);
    throw new AppError(502, 'EMAIL_DELIVERY_FAILED', 'We could not send the code. Please try again.');
  }
};

let sender: Sender = sendViaResend;

/** Test hook: swaps the mail transport. Pass null to restore Resend. */
export const setOtpSenderForTests = (fn: Sender | null): void => {
  sender = fn ?? sendViaResend;
};

export const issueEmailOtp = async (email: string): Promise<number> => {
  const normalized = email.toLowerCase().trim();
  const cooldownMs = env.otpCooldownSeconds * 1000;

  const cooldown = cooldownMs > 0 ? await reserveCooldown(normalized) : null;

  const code = generateCode();
  const issuedAt = new Date();

  const previousActive = await EmailOtp.findOne({ email: normalized, status: 'active' }).sort({
    issuedAt: -1,
    _id: -1,
  });

  let record: IEmailOtp | null = null;
  try {
    // Only the newest successfully delivered code stays valid.
    await EmailOtp.updateMany(
      { email: normalized, status: 'active' },
      { $set: { status: 'superseded' } }
    );
    record = await EmailOtp.create({
      email: normalized,
      codeHash: hashCode(normalized, code),
      issuedAt,
      expiresAt: new Date(issuedAt.getTime() + env.otpTtlMinutes * 60 * 1000),
      purgeAt: new Date(issuedAt.getTime() + 24 * 60 * 60 * 1000),
    });
    await sender(normalized, code);
  } catch (error) {
    // A code nobody received should not block the next attempt.
    if (record) await EmailOtp.deleteOne({ _id: record._id });
    if (previousActive && previousActive.expiresAt.getTime() > Date.now()) {
      await EmailOtp.updateOne(
        { _id: previousActive._id, status: 'superseded' },
        { $set: { status: 'active' } }
      );
    }
    if (cooldown) await releaseCooldown(normalized, cooldown);
    throw error;
  }

  return env.otpCooldownSeconds;
};

/** Resolves on success; throws a specific AppError otherwise. */
export const verifyEmailOtp = async (email: string, code: string): Promise<void> => {
  const normalized = email.toLowerCase().trim();
  if (!/^\d{6}$/.test(code)) {
    throw new AppError(400, 'INVALID_OTP', 'That code is incorrect.');
  }

  const record = await EmailOtp.findOne({ email: normalized }).sort({ issuedAt: -1, _id: -1 });

  if (!record || record.status === 'superseded') {
    throw new AppError(400, 'INVALID_OTP', 'That code is incorrect.');
  }
  if (record.status === 'used') {
    throw new AppError(400, 'OTP_ALREADY_USED', 'This code has already been used. Request a new one.');
  }
  if (record.status === 'locked') {
    throw new AppError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many incorrect attempts. Request a new code.');
  }
  if (record.expiresAt.getTime() <= Date.now()) {
    throw new AppError(400, 'OTP_EXPIRED', 'This code has expired. Request a new one.');
  }

  const expected = Buffer.from(record.codeHash, 'hex');
  const actual = Buffer.from(hashCode(normalized, code), 'hex');
  const matches = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);

  if (matches) {
    const consumed = await EmailOtp.findOneAndUpdate(
      {
        _id: record._id,
        status: 'active',
        codeHash: record.codeHash,
        expiresAt: { $gt: new Date() },
        attempts: { $lt: env.otpMaxAttempts },
      },
      { $set: { status: 'used' } },
      { new: true }
    );
    if (consumed) return;

    const current = await EmailOtp.findById(record._id);
    if (current?.status === 'used') {
      throw new AppError(400, 'OTP_ALREADY_USED', 'This code has already been used. Request a new one.');
    }
    if (current?.status === 'locked' || (current && current.attempts >= env.otpMaxAttempts)) {
      throw new AppError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many incorrect attempts. Request a new code.');
    }
    if (!current || current.status === 'superseded') {
      throw new AppError(400, 'INVALID_OTP', 'That code is incorrect.');
    }
    if (current.expiresAt.getTime() <= Date.now()) {
      throw new AppError(400, 'OTP_EXPIRED', 'This code has expired. Request a new one.');
    }
  }

  const updated = await EmailOtp.findOneAndUpdate(
    {
      _id: record._id,
      status: 'active',
      expiresAt: { $gt: new Date() },
      attempts: { $lt: env.otpMaxAttempts },
    },
    [
      {
        $set: {
          attempts: { $add: ['$attempts', 1] },
          status: {
            $cond: [
              { $gte: [{ $add: ['$attempts', 1] }, env.otpMaxAttempts] },
              'locked',
              '$status',
            ],
          },
        },
      },
    ],
    { new: true, updatePipeline: true }
  );
  if (updated?.status === 'locked') {
    throw new AppError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many incorrect attempts. Request a new code.');
  }
  if (updated) {
    throw new AppError(400, 'INVALID_OTP', 'That code is incorrect.');
  }

  const current = await EmailOtp.findById(record._id);
  if (current?.status === 'used') {
    throw new AppError(400, 'OTP_ALREADY_USED', 'This code has already been used. Request a new one.');
  }
  if (current?.status === 'locked' || (current && current.attempts >= env.otpMaxAttempts)) {
    throw new AppError(429, 'OTP_TOO_MANY_ATTEMPTS', 'Too many incorrect attempts. Request a new code.');
  }
  if (!current || current.status === 'superseded') {
    throw new AppError(400, 'INVALID_OTP', 'That code is incorrect.');
  }
  if (current.expiresAt.getTime() <= Date.now()) {
    throw new AppError(400, 'OTP_EXPIRED', 'This code has expired. Request a new one.');
  }

  throw new AppError(400, 'INVALID_OTP', 'That code is incorrect.');
};
