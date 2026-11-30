import mongoose, { Schema, Document, Model, Types } from 'mongoose';

/**
 * A curated, externally hosted learning resource.
 *
 * CodeVerse never stores third-party content: a document is a pointer (title,
 * description, provider, canonical URL) plus the attribution needed to credit
 * the source. The catalogue is written by the seed script or an admin, never by
 * the browser.
 */

export const RESOURCE_CATEGORIES = [
  'roadmaps',
  'languages',
  'ai-ml',
  'university-courses',
  'learning-resources',
  'books-documentation',
  'interview-prep',
  'project-ideas',
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];

export const RESOURCE_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export type ResourceDifficulty = (typeof RESOURCE_DIFFICULTIES)[number];

export const RESOURCE_PRICING = ['free', 'freemium', 'paid'] as const;
export type ResourcePricing = (typeof RESOURCE_PRICING)[number];

export const RESOURCE_FORMATS = [
  'roadmap',
  'documentation',
  'tutorial',
  'course',
  'book',
  'practice',
  'video',
  'reference',
  'project',
] as const;
export type ResourceFormat = (typeof RESOURCE_FORMATS)[number];

export interface IResourceValidation {
  status: 'unchecked' | 'reachable' | 'blocked' | 'unreachable';
  httpStatus: number | null;
  checkedAt: Date | null;
}

export interface ILearningResource extends Document {
  slug: string;
  title: string;
  description: string;
  category: ResourceCategory;
  subcategory: string;
  provider: string;
  url: string;
  difficulty: ResourceDifficulty;
  pricing: ResourcePricing;
  format: ResourceFormat;
  tags: string[];
  source: string;
  sourceUrl: string;
  attribution: string;
  licenseNote: string;
  featured: boolean;
  order: number;
  active: boolean;
  validation: IResourceValidation;
  createdAt: Date;
  updatedAt: Date;
}

const ValidationSchema = new Schema<IResourceValidation>(
  {
    status: {
      type: String,
      enum: ['unchecked', 'reachable', 'blocked', 'unreachable'],
      default: 'unchecked',
    },
    httpStatus: { type: Number, default: null },
    checkedAt: { type: Date, default: null },
  },
  { _id: false }
);

const LearningResourceSchema = new Schema<ILearningResource>(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 600 },
    category: { type: String, enum: RESOURCE_CATEGORIES, required: true, index: true },
    subcategory: { type: String, required: true, trim: true, maxlength: 80, index: true },
    provider: { type: String, required: true, trim: true, maxlength: 120 },
    // Canonical external URL; the only link CodeVerse stores for the resource.
    url: { type: String, required: true, unique: true, trim: true, maxlength: 500 },
    difficulty: { type: String, enum: RESOURCE_DIFFICULTIES, required: true, index: true },
    pricing: { type: String, enum: RESOURCE_PRICING, required: true, index: true },
    format: { type: String, enum: RESOURCE_FORMATS, required: true },
    tags: { type: [String], default: [], index: true },
    source: { type: String, required: true, trim: true, maxlength: 160 },
    sourceUrl: { type: String, default: '', trim: true, maxlength: 500 },
    attribution: { type: String, default: '', trim: true, maxlength: 300 },
    licenseNote: { type: String, default: '', trim: true, maxlength: 300 },
    featured: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    // Soft delete keeps bookmarks and progress history intact.
    active: { type: Boolean, default: true, index: true },
    validation: { type: ValidationSchema, default: () => ({}) },
  },
  { timestamps: true }
);

LearningResourceSchema.index({ category: 1, active: 1, order: 1 });
LearningResourceSchema.index({ title: 'text', description: 'text', tags: 'text' });

export const LearningResource: Model<ILearningResource> =
  mongoose.models.LearningResource ||
  mongoose.model<ILearningResource>('LearningResource', LearningResourceSchema);

export interface ILearningCategory extends Document {
  slug: string;
  name: string;
  description: string;
  icon: string;
  order: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const LearningCategorySchema = new Schema<ILearningCategory>(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    icon: { type: String, default: 'BookOpen', trim: true, maxlength: 40 },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const LearningCategory: Model<ILearningCategory> =
  mongoose.models.LearningCategory ||
  mongoose.model<ILearningCategory>('LearningCategory', LearningCategorySchema);

/**
 * One bookmark per learner per resource. The compound unique index makes a
 * duplicate bookmark impossible even under concurrent requests.
 */
export interface IUserBookmark extends Document {
  userId: Types.ObjectId;
  resourceId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const UserBookmarkSchema = new Schema<IUserBookmark>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resourceId: { type: Schema.Types.ObjectId, ref: 'LearningResource', required: true, index: true },
  },
  { timestamps: true }
);

UserBookmarkSchema.index({ userId: 1, resourceId: 1 }, { unique: true });

export const UserBookmark: Model<IUserBookmark> =
  mongoose.models.UserBookmark ||
  mongoose.model<IUserBookmark>('UserBookmark', UserBookmarkSchema);

/**
 * Per-learner learning state for one resource. Only the signed-in learner can
 * write it, and it starts empty when the resource is first seen — CodeVerse
 * never seeds progress.
 */
export interface IUserResourceProgress extends Document {
  userId: Types.ObjectId;
  resourceId: Types.ObjectId;
  status: 'started' | 'completed';
  startedAt: Date;
  completedAt: Date | null;
  lastActivityAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserResourceProgressSchema = new Schema<IUserResourceProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resourceId: { type: Schema.Types.ObjectId, ref: 'LearningResource', required: true, index: true },
    status: { type: String, enum: ['started', 'completed'], required: true },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

UserResourceProgressSchema.index({ userId: 1, resourceId: 1 }, { unique: true });

export const UserResourceProgress: Model<IUserResourceProgress> =
  mongoose.models.UserResourceProgress ||
  mongoose.model<IUserResourceProgress>('UserResourceProgress', UserResourceProgressSchema);
