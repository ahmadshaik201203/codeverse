import mongoose, { Schema, Document, Model, Types } from 'mongoose';

/**
 * One document per learner per project.
 *
 * Completed tasks are stored by their blueprint coordinates (`phaseIndex` /
 * `taskIndex`) plus the task text that was shown at the time. The coordinate is
 * what makes completion idempotent; the text is kept so history stays readable
 * if the blueprint is regenerated later.
 */
export interface ICompletedTask {
  key: string;
  phaseIndex: number;
  taskIndex: number;
  text: string;
  completedAt: Date;
}

export type EnrollmentStatus = 'active' | 'completed';

export interface IEnrollment extends Document {
  userId: Types.ObjectId;
  projectId: Types.ObjectId;
  status: EnrollmentStatus;
  completedTasks: ICompletedTask[];
  startedAt: Date;
  lastActivityAt: Date;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const CompletedTaskSchema = new Schema<ICompletedTask>(
  {
    key: { type: String, required: true },
    phaseIndex: { type: Number, required: true, min: 0 },
    taskIndex: { type: Number, required: true, min: 0 },
    text: { type: String, default: '' },
    completedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const EnrollmentSchema = new Schema<IEnrollment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    status: { type: String, enum: ['active', 'completed'], default: 'active' },
    // Sub-documents are keyed by blueprint coordinates, so a task cannot be
    // counted twice even if the button is clicked repeatedly.
    completedTasks: { type: [CompletedTaskSchema], default: [] },
    startedAt: { type: Date, default: Date.now },
    lastActivityAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

EnrollmentSchema.index({ userId: 1, projectId: 1 }, { unique: true });

export const Enrollment: Model<IEnrollment> =
  mongoose.models.Enrollment || mongoose.model<IEnrollment>('Enrollment', EnrollmentSchema);
