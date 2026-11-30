import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { Project } from '../models/Project';
import { Blueprint, type IBlueprint } from '../models/Blueprint';
import { Enrollment, type IEnrollment } from '../models/Enrollment';
import { User } from '../models/User';
import { AppError } from '../middleware/error';
import type { AuthRequest } from '../middleware/auth';
/**
 * Project roadmap progress.
 *
 * Everything here is server-owned: the learner never sends a task list or a
 * completion count. Task coordinates are validated against the saved blueprint
 * and completion is idempotent.
 *
 * Roadmap ticks deliberately award **no XP**. XP is reserved for verified
 * submissions (verified tasks, code reviews, sandbox runs), so ticking a box
 * cannot mint anything.
 */

const PROJECT_BADGE = {
  id: 'project-finisher',
  name: 'Project finisher',
  icon: 'Award',
  description: 'Completed every task in a project roadmap.',
};

const taskKey = (phaseIndex: number, taskIndex: number): string => `${phaseIndex}:${taskIndex}`;

const resolveProject = async (identifier: string) => {
  const trimmed = identifier.trim();
  if (mongoose.isValidObjectId(trimmed)) {
    const byId = await Project.findById(trimmed);
    if (byId) return byId;
  }
  return Project.findOne({ slug: trimmed.toLowerCase() });
};

/**
 * Completed work, keyed by position, carrying the exact task text the learner
 * ticked. A regenerated blueprint can place different work at the same
 * coordinates, and a stale key must never mark that new task as done.
 */
const completedTaskText = (enrollment: IEnrollment | null): Map<string, string> =>
  new Map((enrollment?.completedTasks ?? []).map((task) => [task.key, task.text]));

interface RoadmapPhase {
  phase: string;
  phaseIndex: number;
  tasks: Array<{ taskIndex: number; text: string; completed: boolean }>;
}

/**
 * Tasks come from the blueprint stored for this learner, never from the client.
 * A task counts as completed only when the stored completion matches both the
 * coordinates and the text, so regenerating a blueprint cannot silently attach
 * old ticks to new work.
 */
const buildRoadmap = (
  blueprint: IBlueprint | null,
  completed: Map<string, string>
): RoadmapPhase[] =>
  (blueprint?.steps ?? []).map((step, phaseIndex) => ({
    phase: step.phase,
    phaseIndex,
    tasks: (step.tasks ?? []).map((text, taskIndex) => ({
      taskIndex,
      text,
      completed: completed.get(taskKey(phaseIndex, taskIndex)) === text,
    })),
  }));

const progressOf = (roadmap: RoadmapPhase[]) => {
  const total = roadmap.reduce((sum, phase) => sum + phase.tasks.length, 0);
  const completed = roadmap.reduce(
    (sum, phase) => sum + phase.tasks.filter((task) => task.completed).length,
    0
  );
  return {
    total,
    completed,
    percent: total > 0 ? Math.round((completed / total) * 100) : 0,
  };
};

const projectSummary = (project: {
  _id: mongoose.Types.ObjectId;
  slug?: string;
  title: string;
  difficulty?: string;
  domainSlug?: string;
  estimatedTime?: string;
}) => ({
  _id: String(project._id),
  slug: project.slug ?? String(project._id),
  title: project.title,
  difficulty: project.difficulty ?? '',
  domainSlug: project.domainSlug ?? '',
  estimatedTime: project.estimatedTime ?? '',
});

const enrollmentSummary = (enrollment: IEnrollment | null) => ({
  status: enrollment?.status ?? null,
  startedAt: enrollment?.startedAt ?? null,
  lastActivityAt: enrollment?.lastActivityAt ?? null,
  completedAt: enrollment?.completedAt ?? null,
  completedTaskKeys: (enrollment?.completedTasks ?? []).map((task) => task.key),
});

const requireUserId = (req: Request): string => {
  const userId = (req as AuthRequest).user?.id;
  if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  return userId;
};

/** POST /api/progress/start — enrol the signed-in learner in a project. */
export const startProject = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const { projectId } = req.body as { projectId?: string };

    if (!projectId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'A project ID or slug is required.');
    }

    const project = await resolveProject(projectId);
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Project not found.');
    }

    const enrollment = await Enrollment.findOneAndUpdate(
      { userId, projectId: project._id },
      {
        $setOnInsert: {
          userId,
          projectId: project._id,
          status: 'active',
          completedTasks: [],
          startedAt: new Date(),
          lastActivityAt: new Date(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).exec();

    const blueprint = await Blueprint.findOne({ userId, projectId: project._id }).exec();
    const roadmap = buildRoadmap(blueprint, completedTaskText(enrollment));

    res.json({
      project: projectSummary(project),
      enrolled: true,
      enrollment: enrollmentSummary(enrollment),
      hasBlueprint: !!blueprint,
      roadmap,
      progress: progressOf(roadmap),
    });
  } catch (error) {
    next(error);
  }
};

/** GET /api/progress/me — every project the learner has started. */
export const getMyProjects = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);

    const enrollments = await Enrollment.find({ userId }).sort({ lastActivityAt: -1 }).exec();
    const entries = [];

    for (const enrollment of enrollments) {
      const project = await Project.findById(enrollment.projectId);
      if (!project) continue;

      const blueprint = await Blueprint.findOne({ userId, projectId: project._id }).exec();
      const roadmap = buildRoadmap(blueprint, completedTaskText(enrollment));

      entries.push({
        project: projectSummary(project),
        enrollment: enrollmentSummary(enrollment),
        hasBlueprint: !!blueprint,
        progress: progressOf(roadmap),
      });
    }

    res.json({ count: entries.length, enrollments: entries });
  } catch (error) {
    next(error);
  }
};

/** GET /api/progress/:projectId — roadmap plus saved completion state. */
export const getProjectProgress = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const identifier = String(req.params.projectId ?? '');

    const project = await resolveProject(identifier);
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Project not found.');
    }

    const [enrollment, blueprint] = await Promise.all([
      Enrollment.findOne({ userId, projectId: project._id }).exec(),
      Blueprint.findOne({ userId, projectId: project._id }).exec(),
    ]);

    const roadmap = buildRoadmap(blueprint, completedTaskText(enrollment));

    res.json({
      project: projectSummary(project),
      enrolled: !!enrollment,
      enrollment: enrollmentSummary(enrollment),
      hasBlueprint: !!blueprint,
      blueprintGeneratedAt: blueprint?.generatedAt ?? null,
      roadmap,
      progress: progressOf(roadmap),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Records a completed roadmap task.
 *
 * A task can only be completed when it exists in the learner's saved blueprint,
 * which is why a blueprint must be generated first. Completion is tracked for
 * progress only and never awards XP; verified submissions are the only XP
 * source. There is deliberately no "uncomplete" path, because completion is
 * part of the learner's saved record.
 */
export const completeTask = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const { projectId, phaseIndex, taskIndex } = req.body as {
      projectId?: string;
      phaseIndex?: number;
      taskIndex?: number;
    };

    if (!projectId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'A project ID or slug is required.');
    }
    if (
      typeof phaseIndex !== 'number' ||
      typeof taskIndex !== 'number' ||
      !Number.isInteger(phaseIndex) ||
      !Number.isInteger(taskIndex) ||
      phaseIndex < 0 ||
      taskIndex < 0
    ) {
      throw new AppError(
        422,
        'VALIDATION_ERROR',
        'phaseIndex and taskIndex must be non-negative integers.'
      );
    }

    const project = await resolveProject(projectId);
    if (!project) {
      throw new AppError(404, 'NOT_FOUND', 'Project not found.');
    }

    const blueprint = await Blueprint.findOne({ userId, projectId: project._id }).exec();
    if (!blueprint) {
      throw new AppError(
        404,
        'BLUEPRINT_NOT_FOUND',
        'Generate this project’s blueprint before completing roadmap tasks.'
      );
    }

    const phase = blueprint.steps[phaseIndex];
    if (!phase) {
      throw new AppError(422, 'VALIDATION_ERROR', 'That blueprint phase does not exist.');
    }
    const task = phase.tasks[taskIndex];
    if (typeof task !== 'string') {
      throw new AppError(422, 'VALIDATION_ERROR', 'That phase has no task at that position.');
    }

    const key = taskKey(phaseIndex, taskIndex);

    // Create the enrolment if this is the learner's first action on the project.
    await Enrollment.updateOne(
      { userId, projectId: project._id },
      {
        $setOnInsert: {
          userId,
          projectId: project._id,
          status: 'active',
          completedTasks: [],
          startedAt: new Date(),
          lastActivityAt: new Date(),
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    ).exec();

    // A regenerated blueprint can reuse a coordinate for different work, so a
    // stale record for that key must be replaced. Both the replacement and the
    // append happen in one atomic document write: `$filter` removes only entries
    // whose key matches and whose text differs, then `$cond` appends the new tick
    // only when that key is absent. Because every stage of the pipeline reads the
    // same pre-image, two concurrent ticks can neither duplicate nor drop an
    // entry, and an entry for a different coordinate is never touched.
    const now = new Date();
    const prior = await Enrollment.findOne({ userId, projectId: project._id }).exec();
    const alreadyRecorded = (prior?.completedTasks ?? []).some(
      (entry) => entry.key === key && entry.text === task
    );

    const updated = await Enrollment.findOneAndUpdate(
      { userId, projectId: project._id },
      [
        {
          $set: {
            completedTasks: {
              $let: {
                vars: {
                  kept: {
                    $filter: {
                      input: { $ifNull: ['$completedTasks', []] },
                      as: 'entry',
                      cond: {
                        $or: [
                          { $ne: ['$$entry.key', key] },
                          { $eq: ['$$entry.text', task] },
                        ],
                      },
                    },
                  },
                },
                // The append decision reads the filtered list, so a replaced
                // (stale) entry is re-added with the current task text.
                in: {
                  $concatArrays: [
                    '$$kept',
                    {
                      $cond: [
                        {
                          $in: [
                            key,
                            {
                              $map: {
                                input: '$$kept',
                                as: 'entry',
                                in: '$$entry.key',
                              },
                            },
                          ],
                        },
                        [],
                        [{ key, phaseIndex, taskIndex, text: task, completedAt: now }],
                      ],
                    },
                  ],
                },
              },
            },
            lastActivityAt: now,
          },
        },
      ],
      // An aggregation pipeline needs the explicit opt-in in this Mongoose major.
      { new: true, updatePipeline: true }
    ).exec();

    if (!updated) {
      throw new AppError(404, 'ENROLLMENT_NOT_FOUND', 'Your project enrolment could not be read.');
    }

    const roadmap = buildRoadmap(blueprint, completedTaskText(updated));
    const progress = progressOf(roadmap);

    let status = updated.status;
    let completedProject = false;

    if (progress.total > 0 && progress.completed >= progress.total && status !== 'completed') {
      await Enrollment.updateOne(
        { userId, projectId: project._id },
        { $set: { status: 'completed', completedAt: new Date() } }
      ).exec();
      status = 'completed';
      completedProject = true;

      await User.updateOne(
        { _id: userId },
        { $addToSet: { completedProjects: project._id } }
      ).exec();
      await User.updateOne(
        { _id: userId, 'badges.id': { $ne: PROJECT_BADGE.id } },
        { $push: { badges: { ...PROJECT_BADGE, unlockedAt: new Date() } } }
      ).exec();
    }

    res.json({
      duplicate: alreadyRecorded,
      status,
      completedProject,
      progress,
      roadmap,
    });
  } catch (error) {
    next(error);
  }
};

