/**
 * Explore & Learn client helpers.
 *
 * The query builder is pure so search/filter behaviour can be tested without a
 * browser or a server, and so every request is constructed in one place.
 */

export type ResourceCategoryKey =
  | 'roadmaps'
  | 'languages'
  | 'ai-ml'
  | 'university-courses'
  | 'learning-resources'
  | 'books-documentation'
  | 'interview-prep'
  | 'project-ideas';

export type ResourceDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type ResourcePricing = 'free' | 'freemium' | 'paid';

export interface ResourceProgress {
  status: 'started' | 'completed';
  startedAt: string;
  completedAt: string | null;
}

export interface ResourceSummary {
  slug: string;
  title: string;
  description: string;
  category: ResourceCategoryKey;
  subcategory?: string;
  provider: string;
  url: string;
  difficulty: ResourceDifficulty;
  pricing: ResourcePricing;
  format: string;
  tags: string[];
  featured?: boolean;
  bookmarked: boolean;
  progress: ResourceProgress | null;
}

export interface ResourceDetail extends ResourceSummary {
  source: string;
  sourceUrl: string;
  attribution: string;
  licenseNote: string;
  lastVerifiedAt: string | null;
}

export interface ResourceCategory {
  slug: ResourceCategoryKey;
  name: string;
  description: string;
  icon: string;
  count: number;
}

export interface ResourceListResponse {
  total: number;
  page: number;
  limit: number;
  pages: number;
  items: ResourceSummary[];
}

export interface ResourceQuery {
  q?: string;
  category?: string;
  difficulty?: string;
  pricing?: string;
  format?: string;
  subcategory?: string;
  tag?: string;
  page?: number;
  limit?: number;
  sort?: 'featured' | 'title' | 'newest';
}

export const RESOURCE_DIFFICULTIES: ResourceDifficulty[] = ['beginner', 'intermediate', 'advanced'];
export const RESOURCE_PRICING: ResourcePricing[] = ['free', 'freemium', 'paid'];
export const RESOURCES_PER_PAGE = 12;

/**
 * Builds the query string for `GET /api/resources`. Empty values are dropped so
 * "all categories" means "no filter", and paging is clamped to safe bounds.
 */
export const buildResourceQuery = (query: ResourceQuery): string => {
  const params = new URLSearchParams();

  const trimmedSearch = query.q?.trim();
  if (trimmedSearch) params.set('q', trimmedSearch);

  if (query.category && query.category !== 'all') params.set('category', query.category);
  if (query.difficulty && query.difficulty !== 'all') params.set('difficulty', query.difficulty);
  if (query.pricing && query.pricing !== 'all') params.set('pricing', query.pricing);
  if (query.format) params.set('format', query.format);
  if (query.subcategory) params.set('subcategory', query.subcategory);
  if (query.tag) params.set('tag', query.tag);

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  params.set('page', String(page));
  params.set('limit', String(Math.min(48, Math.max(1, Math.trunc(query.limit ?? RESOURCES_PER_PAGE)))));

  if (query.sort && query.sort !== 'featured') params.set('sort', query.sort);

  return params.toString();
};

export const difficultyLabel = (difficulty: ResourceDifficulty): string =>
  difficulty.charAt(0).toUpperCase() + difficulty.slice(1);

export const pricingLabel = (pricing: ResourcePricing): string => {
  if (pricing === 'free') return 'Free';
  if (pricing === 'freemium') return 'Free to audit';
  return 'Paid';
};

export const formatLabel = (format: string): string => {
  const labels: Record<string, string> = {
    roadmap: 'Roadmap',
    documentation: 'Documentation',
    tutorial: 'Tutorial',
    course: 'Course',
    book: 'Book',
    practice: 'Practice',
    video: 'Video',
    reference: 'Reference',
    project: 'Project',
  };
  return labels[format] ?? 'Resource';
};

export const progressLabel = (progress: ResourceProgress | null): string => {
  if (!progress) return 'Not started';
  return progress.status === 'completed' ? 'Completed' : 'In progress';
};
