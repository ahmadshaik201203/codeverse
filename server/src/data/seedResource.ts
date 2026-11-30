import type {
  ResourceCategory,
  ResourceDifficulty,
  ResourceFormat,
  ResourcePricing,
} from '../models/LearningResource';

/**
 * Shape of a curated catalogue entry.
 *
 * Every entry points at the official or primary source and records where the
 * discovery came from (`source`, `sourceUrl`). Nothing is copied from the
 * source: CodeVerse stores metadata and links out.
 */
export interface SeedResource {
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
  featured?: boolean;
  order?: number;
}
