import type { SeedResource } from './seedResource';
import { learningResourcesPartA } from './learningResourcesPartA';
import { learningResourcesPartB } from './learningResourcesPartB';

/**
 * The curated Explore & Learn catalogue.
 *
 * Sourced from sindresorhus/awesome and the curated lists it links to
 * (awesome-courses, awesome-roadmaps, awesome-machine-learning,
 * awesome-deep-learning, awesome-generative-ai, awesome-algorithms,
 * awesome-competitive-programming), plus each provider's own documentation.
 * Every entry points at the original resource; nothing is mirrored.
 */
export const learningResources: SeedResource[] = [
  ...learningResourcesPartA,
  ...learningResourcesPartB,
];
