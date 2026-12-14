import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IEmailOtpCooldown extends Document {
  email: string;
  nextAllowedAt: Date;
  purgeAt: Date;
}

const EmailOtpCooldownSchema = new Schema<IEmailOtpCooldown>({
  email: { type: String, required: true, lowercase: true, trim: true },
  nextAllowedAt: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
});

EmailOtpCooldownSchema.index({ email: 1 }, { unique: true });
EmailOtpCooldownSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export const EmailOtpCooldown: Model<IEmailOtpCooldown> =
  mongoose.models.EmailOtpCooldown ||
  mongoose.model<IEmailOtpCooldown>('EmailOtpCooldown', EmailOtpCooldownSchema);
