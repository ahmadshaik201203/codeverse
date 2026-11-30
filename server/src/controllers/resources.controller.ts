import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import {
  LearningCategory,
  LearningResource,
  RESOURCE_DIFFICULTIES,
  RESOURCE_FORMATS,
  RESOURCE_PRICING,
  UserBookmark,
  UserResourceProgress,
  type ILearningResource,
  type ResourceCategory,
  type ResourceDifficulty,
  type ResourceFormat,
  type ResourcePricing,
} from '../models/LearningResource';
import { domainResourceMap } from '../data/domainResourceMap';
import { AppError } from '../middleware/error';
import type { AuthRequest } from '../middleware/auth';

/**
 * Explore & Learn catalogue API.
 *
 * Reads are scoped to the signed-in learner only for personal state (bookmarks
 * and progress); the catalogue itself is shared. Every write to a bookmark or a
 * progress row uses the authenticated user id, never an id from the request.
 */

const MAX_LIMIT = 48;
const DEFAULT_LIMIT = 12;

/** Mongoose's own filter type, taken from the model so it survives version changes. */
type ResourceFilter = mongoose.QueryFilter<ILearningResource>;

const requireUserId = (req: Request): string => {
  const userId = (req as AuthRequest).user?.id;
  if (!userId) throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  return userId;
};

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePositiveInt = (value: unknown, fallback: number, max: number): number => {
  const parsed = typeof value === 'string' ? Number.parseInt(value, 10) : NaN;
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
};

const asString = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

const isCategory = (value: string): value is ResourceCategory =>
  [
    'roadmaps',
    'languages',
    'ai-ml',
    'university-courses',
    'learning-resources',
    'books-documentation',
    'interview-prep',
    'project-ideas',
  ].includes(value);

interface ResourceState {
  bookmarked: boolean;
  progress: {
    status: 'started' | 'completed';
    startedAt: Date;
    completedAt: Date | null;
  } | null;
}

const emptyState: ResourceState = { bookmarked: false, progress: null };

const buildStateMap = async (
  userId: string,
  resourceIds: mongoose.Types.ObjectId[]
): Promise<Map<string, ResourceState>> => {
  const state = new Map<string, ResourceState>();
  if (resourceIds.length === 0) return state;

  const [bookmarks, progressRows] = await Promise.all([
    UserBookmark.find({ userId, resourceId: { $in: resourceIds } }).lean(),
    UserResourceProgress.find({ userId, resourceId: { $in: resourceIds } }).lean(),
  ]);

  for (const id of resourceIds) state.set(String(id), { ...emptyState });

  for (const bookmark of bookmarks) {
    const entry = state.get(String(bookmark.resourceId));
    if (entry) entry.bookmarked = true;
  }
  for (const row of progressRows) {
    const entry = state.get(String(row.resourceId));
    if (entry) {
      entry.progress = {
        status: row.status,
        startedAt: row.startedAt,
        completedAt: row.completedAt,
      };
    }
  }

  return state;
};

const serialize = (resource: ILearningResource, state: ResourceState) => ({
  slug: resource.slug,
  title: resource.title,
  description: resource.description,
  category: resource.category,
  subcategory: resource.subcategory,
  provider: resource.provider,
  url: resource.url,
  difficulty: resource.difficulty,
  pricing: resource.pricing,
  format: resource.format,
  tags: resource.tags,
  featured: resource.featured,
  bookmarked: state.bookmarked,
  progress: state.progress,
});

const buildFilter = (req: Request): ResourceFilter => {
  const filter: ResourceFilter = { active: true };

  const category = asString(req.query.category);
  if (category) {
    if (!isCategory(category)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Unknown resource category.');
    }
    filter.category = category;
  }

  const difficulty = asString(req.query.difficulty);
  if (difficulty) {
    if (!(RESOURCE_DIFFICULTIES as readonly string[]).includes(difficulty)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Unknown difficulty filter.');
    }
    filter.difficulty = difficulty as ResourceDifficulty;
  }

  const pricing = asString(req.query.pricing);
  if (pricing) {
    if (!(RESOURCE_PRICING as readonly string[]).includes(pricing)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Unknown pricing filter.');
    }
    filter.pricing = pricing as ResourcePricing;
  }

  const format = asString(req.query.format);
  if (format) {
    if (!(RESOURCE_FORMATS as readonly string[]).includes(format)) {
      throw new AppError(422, 'VALIDATION_ERROR', 'Unknown format filter.');
    }
    filter.format = format as ResourceFormat;
  }

  const subcategory = asString(req.query.subcategory);
  if (subcategory) filter.subcategory = subcategory;

  const tag = asString(req.query.tag);
  if (tag) filter.tags = tag.toLowerCase();

  const tags = asString(req.query.tags)
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
  if (tags.length > 0) filter.tags = { $in: tags };

  const q = asString(req.query.q).slice(0, 120);
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { title: pattern },
      { description: pattern },
      { provider: pattern },
      { subcategory: pattern },
      { tags: pattern },
    ];
  }

  return filter;
};

/** GET /api/resources — paginated, filtered catalogue with the caller's state. */
export const listResources = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const page = parsePositiveInt(req.query.page, 1, 10_000);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const sortKey = asString(req.query.sort) || 'featured';

    const filter = buildFilter(req);

    const sort: Record<string, 1 | -1> =
      sortKey === 'title'
        ? { title: 1 }
        : sortKey === 'newest'
          ? { createdAt: -1 }
          : { featured: -1, order: 1, title: 1 };

    const [total, resources] = await Promise.all([
      LearningResource.countDocuments(filter),
      LearningResource.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
    ]);

    const stateMap = await buildStateMap(
      userId,
      resources.map((resource) => resource._id as mongoose.Types.ObjectId)
    );

    res.json({
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
      items: resources.map((resource) =>
        serialize(resource, stateMap.get(String(resource._id)) ?? emptyState)
      ),
    });
  } catch (error) {
    next(error);
  }
};

/** GET /api/resources/categories — the eight sections with live counts. */
export const listCategories = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [categories, counts] = await Promise.all([
      LearningCategory.find({ active: true }).sort({ order: 1 }).lean(),
      LearningResource.aggregate<{ _id: ResourceCategory; count: number }>([
        { $match: { active: true } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((entry) => [entry._id, entry.count]));

    res.json({
      categories: categories.map((category) => ({
        slug: category.slug,
        name: category.name,
        description: category.description,
        icon: category.icon,
        order: category.order,
        count: countMap.get(category.slug as ResourceCategory) ?? 0,
      })),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/resources/recommended — contextual picks.
 *
 * `domain` maps a CodeVerse domain to the tags/subcategories that make sense for
 * it; `q` searches a milestone title. No personalisation beyond what the learner
 * already chose, and nothing is fabricated: if there is no match the response is
 * simply empty.
 */
export const recommendResources = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    requireUserId(req);
    const domain = asString(req.query.domain);
    const q = asString(req.query.q).slice(0, 120);
    const limit = parsePositiveInt(req.query.limit, 4, 12);

    const mapping = domain ? domainResourceMap[domain] : undefined;
    const category = asString(req.query.category);
    const filter: ResourceFilter = { active: true };

    if (category) {
      if (!isCategory(category)) {
        throw new AppError(422, 'VALIDATION_ERROR', 'Unknown resource category.');
      }
      filter.category = category;
    }

    if (q) {
      const pattern = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: pattern }, { subcategory: pattern }, { tags: pattern }];
    } else if (mapping) {
      filter.$or = [
        ...(mapping.tags.length > 0 ? [{ tags: { $in: mapping.tags } }] : []),
        ...(mapping.subcategories.length > 0
          ? [{ subcategory: { $in: mapping.subcategories } }]
          : []),
      ];
      if (filter.$or.length === 0) delete filter.$or;
    }

    let resources = await LearningResource.find(filter)
      .sort({ featured: -1, order: 1, title: 1 })
      .limit(limit)
      .exec();

    // A milestone title often has no literal catalogue match. Fall back to the
    // domain mapping rather than showing nothing, but never invent an entry.
    if (resources.length === 0 && q && mapping) {
      const domainOr = [
        ...(mapping.tags.length > 0 ? [{ tags: { $in: mapping.tags } }] : []),
        ...(mapping.subcategories.length > 0
          ? [{ subcategory: { $in: mapping.subcategories } }]
          : []),
      ];
      if (domainOr.length > 0) {
        const fallback: ResourceFilter = { active: true, $or: domainOr };
        if (category) fallback.category = category as ResourceCategory;
        resources = await LearningResource.find(fallback)
          .sort({ featured: -1, order: 1, title: 1 })
          .limit(limit)
          .exec();
      }
    }

    res.json({
      items: resources.map((resource) => ({
        slug: resource.slug,
        title: resource.title,
        description: resource.description,
        category: resource.category,
        subcategory: resource.subcategory,
        difficulty: resource.difficulty,
        pricing: resource.pricing,
        provider: resource.provider,
        url: resource.url,
        tags: resource.tags,
      })),
    });
  } catch (error) {
    next(error);
  }
};

/** GET /api/resources/bookmarks — everything this learner saved, with progress. */
export const listBookmarks = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const bookmarks = await UserBookmark.find({ userId }).sort({ createdAt: -1 }).lean();

    const resources = await LearningResource.find({
      _id: { $in: bookmarks.map((bookmark) => bookmark.resourceId) },
      active: true,
    }).exec();

    const byId = new Map(resources.map((resource) => [String(resource._id), resource]));
    // Keep the bookmark order; a resource archived mid-flight is skipped.
    const ordered = bookmarks.flatMap((bookmark) => {
      const found = byId.get(String(bookmark.resourceId));
      return found ? [found] : [];
    });

    const stateMap = await buildStateMap(
      userId,
      ordered.map((resource) => resource._id as mongoose.Types.ObjectId)
    );

    res.json({
      count: ordered.length,
      items: ordered.map((resource) =>
        serialize(resource, stateMap.get(String(resource._id)) ?? emptyState)
      ),
    });
  } catch (error) {
    next(error);
  }
};

const findResourceBySlug = async (slug: string): Promise<ILearningResource> => {
  const resource = await LearningResource.findOne({ slug, active: true });
  if (!resource) throw new AppError(404, 'NOT_FOUND', 'Resource not found.');
  return resource;
};

/** GET /api/resources/:slug — detail plus related resources and caller state. */
export const getResource = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const resource = await findResourceBySlug(String(req.params.slug));

    const related = await LearningResource.find({
      active: true,
      slug: { $ne: resource.slug },
      $or: [{ subcategory: resource.subcategory }, { tags: { $in: resource.tags } }],
    })
      .sort({ featured: -1, order: 1 })
      .limit(6)
      .exec();

    const stateMap = await buildStateMap(userId, [
      resource._id as mongoose.Types.ObjectId,
      ...related.map((item) => item._id as mongoose.Types.ObjectId),
    ]);

    res.json({
      resource: {
        ...serialize(resource, stateMap.get(String(resource._id)) ?? emptyState),
        source: resource.source,
        sourceUrl: resource.sourceUrl,
        attribution: resource.attribution,
        licenseNote: resource.licenseNote,
        lastVerifiedAt: resource.validation?.checkedAt ?? null,
      },
      related: related.map((item) =>
        serialize(item, stateMap.get(String(item._id)) ?? emptyState)
      ),
    });
  } catch (error) {
    next(error);
  }
};

/** POST /api/resources/:slug/bookmark — idempotent save. */
export const addBookmark = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const resource = await findResourceBySlug(String(req.params.slug));

    await UserBookmark.updateOne(
      { userId, resourceId: resource._id },
      { $setOnInsert: { userId, resourceId: resource._id } },
      { upsert: true }
    ).exec();

    res.json({ slug: resource.slug, bookmarked: true });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/resources/:slug/bookmark — removing a save only affects the caller. */
export const removeBookmark = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const resource = await findResourceBySlug(String(req.params.slug));

    await UserBookmark.deleteOne({ userId, resourceId: resource._id }).exec();

    res.json({ slug: resource.slug, bookmarked: false });
  } catch (error) {
    next(error);
  }
};

/** PUT /api/resources/:slug/progress — the learner's own start/complete state. */
export const setProgress = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const userId = requireUserId(req);
    const resource = await findResourceBySlug(String(req.params.slug));
    const status = asString((req.body as { status?: string }).status);

    if (status !== 'started' && status !== 'completed') {
      throw new AppError(422, 'VALIDATION_ERROR', 'status must be "started" or "completed".');
    }

    const now = new Date();
    const existing = await UserResourceProgress.findOne({ userId, resourceId: resource._id });

    if (!existing) {
      await UserResourceProgress.create({
        userId,
        resourceId: resource._id,
        status,
        startedAt: now,
        completedAt: status === 'completed' ? now : null,
        lastActivityAt: now,
      });
    } else {
      existing.status = status;
      existing.lastActivityAt = now;
      if (status === 'completed' && !existing.completedAt) existing.completedAt = now;
      if (status === 'started') existing.completedAt = null;
      await existing.save();
    }

    const saved = await UserResourceProgress.findOne({ userId, resourceId: resource._id }).lean();

    res.json({
      slug: resource.slug,
      progress: saved
        ? { status: saved.status, startedAt: saved.startedAt, completedAt: saved.completedAt }
        : null,
    });
  } catch (error) {
    next(error);
  }
};

// ── Admin catalogue management ─────────────────────────────────────────────

const asSlug = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

const readResourcePayload = (body: Record<string, unknown>) => {
  const title = asString(body.title);
  const description = asString(body.description);
  const category = asString(body.category);
  const subcategory = asString(body.subcategory);
  const provider = asString(body.provider);
  const url = asString(body.url);
  const difficulty = asString(body.difficulty);
  const pricing = asString(body.pricing);
  const format = asString(body.format);

  if (!title || !description || !subcategory || !provider) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'title, description, subcategory and provider are required.'
    );
  }
  if (!isCategory(category)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Unknown resource category.');
  }
  if (!(RESOURCE_DIFFICULTIES as readonly string[]).includes(difficulty)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Unknown difficulty.');
  }
  if (!(RESOURCE_PRICING as readonly string[]).includes(pricing)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Unknown pricing status.');
  }
  if (!(RESOURCE_FORMATS as readonly string[]).includes(format)) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Unknown format.');
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new AppError(422, 'VALIDATION_ERROR', 'A valid absolute URL is required.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AppError(422, 'VALIDATION_ERROR', 'Only http(s) resource URLs are allowed.');
  }

  const tags = Array.isArray(body.tags)
    ? body.tags
        .map((tag) => (typeof tag === 'string' ? tag.trim().toLowerCase() : ''))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  return {
    title,
    description,
    category,
    subcategory,
    provider,
    url,
    difficulty: difficulty as ResourceDifficulty,
    pricing: pricing as ResourcePricing,
    format: format as ResourceFormat,
    tags,
    source: asString(body.source) || 'Admin curated',
    sourceUrl: asString(body.sourceUrl),
    featured: body.featured === true,
    order: typeof body.order === 'number' ? body.order : 0,
  };
};

/** POST /api/resources — admin-only catalogue entry. */
export const createResource = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const payload = readResourcePayload((req.body ?? {}) as Record<string, unknown>);
    const requestedSlug = asString((req.body as { slug?: string }).slug);
    const slug = asSlug(requestedSlug || payload.title);

    if (!slug) throw new AppError(422, 'VALIDATION_ERROR', 'A slug could not be derived.');
    if (await LearningResource.exists({ slug })) {
      throw new AppError(409, 'DUPLICATE_RESOURCE', 'A resource with that slug already exists.');
    }
    if (await LearningResource.exists({ url: payload.url })) {
      throw new AppError(409, 'DUPLICATE_RESOURCE', 'A resource with that URL already exists.');
    }

    const created = await LearningResource.create({
      ...payload,
      slug,
      active: true,
      attribution: asString((req.body as { attribution?: string }).attribution) || 'Admin curated.',
      licenseNote: 'Metadata only; links to the original resource.',
    });

    res.status(201).json({ resource: serialize(created, emptyState) });
  } catch (error) {
    next(error);
  }
};

/** PATCH /api/resources/:slug — admin-only update of catalogue metadata. */
export const updateResource = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const resource = await findResourceBySlug(String(req.params.slug));
    const payload = readResourcePayload((req.body ?? {}) as Record<string, unknown>);

    if (payload.url !== resource.url) {
      const clash = await LearningResource.exists({ url: payload.url, _id: { $ne: resource._id } });
      if (clash) {
        throw new AppError(409, 'DUPLICATE_RESOURCE', 'Another resource already uses that URL.');
      }
    }

    Object.assign(resource, payload);
    resource.validation = { status: 'unchecked', httpStatus: null, checkedAt: null };
    await resource.save();

    res.json({ resource: serialize(resource, emptyState) });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/resources/:slug — admin-only soft delete.
 *
 * The row stays so bookmarks and completion history keep resolving; it simply
 * disappears from the catalogue and recommendations.
 */
export const archiveResource = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const resource = await findResourceBySlug(String(req.params.slug));
    resource.active = false;
    await resource.save();

    res.json({ slug: resource.slug, active: false });
  } catch (error) {
    next(error);
  }
};
