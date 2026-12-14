import mongoose, { Schema, Document, Model } from 'mongoose';

export type EmailOtpStatus = 'active' | 'used' | 'superseded' | 'locked';

/** Stores only a keyed hash of the one-time code; the plain code is never persisted. */
export interface IEmailOtp extends Document {
  email: string;
  codeHash: string;
  attempts: number;
  issuedAt: Date;
  expiresAt: Date;
  /** TTL removal time, kept well past expiry so specific errors stay accurate. */
  purgeAt: Date;
  status: EmailOtpStatus;
}

const EmailOtpSchema = new Schema<IEmailOtp>({
  email: { type: String, required: true, lowercase: true, trim: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  issuedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
  status: {
    type: String,
    enum: ['active', 'used', 'superseded', 'locked'],
    default: 'active',
  },
});

EmailOtpSchema.index({ email: 1, issuedAt: -1 });
EmailOtpSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export const EmailOtp: Model<IEmailOtp> =
  mongoose.models.EmailOtp || mongoose.model<IEmailOtp>('EmailOtp', EmailOtpSchema);
