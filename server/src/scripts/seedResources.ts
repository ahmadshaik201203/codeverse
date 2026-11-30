import dns from 'dns';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { learningCategories } from '../data/learningCategories';
import { learningResources } from '../data/learningResources';
import { LearningCategory, LearningResource } from '../models/LearningResource';

/**
 * Controlled import for the Explore & Learn catalogue.
 *
 * Run with `npm run seed:resources`. The script is idempotent: resources are
 * matched by slug, so re-running updates metadata instead of duplicating rows.
 * It never writes bookmarks or progress — those belong to learners only.
 *
 * Validation state is deliberately left untouched here; run
 * `npm run validate:resources` afterwards to check every external URL.
 */

dotenv.config();

// Some machines resolve through a local stub that refuses SRV queries, which
// breaks `mongodb+srv://` URLs. Use public resolvers, exactly as db.ts does.
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Non-fatal: some environments forbid changing DNS servers.
}

const isHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/** Rejects duplicates and malformed entries before anything touches the database. */
const assertCatalogueIsClean = (): void => {
  const slugs = new Set<string>();
  const urls = new Set<string>();

  for (const resource of learningResources) {
    if (!resource.slug || !/^[a-z0-9-]+$/.test(resource.slug)) {
      throw new Error(`Invalid slug: ${resource.slug}`);
    }
    if (slugs.has(resource.slug)) throw new Error(`Duplicate slug: ${resource.slug}`);
    slugs.add(resource.slug);

    if (!isHttpUrl(resource.url)) throw new Error(`Invalid URL for ${resource.slug}`);
    if (urls.has(resource.url)) throw new Error(`Duplicate URL: ${resource.url}`);
    urls.add(resource.url);
  }
};

const seed = async (): Promise<void> => {
  assertCatalogueIsClean();

  const connStr = process.env.MONGODB_URI || 'mongodb://localhost:27017/codeverse';
  await mongoose.connect(connStr);
  console.log('[Seed] Connected for learning resources');

  let categoriesAdded = 0;
  for (const category of learningCategories) {
    const result = await LearningCategory.updateOne(
      { slug: category.slug },
      { $set: category },
      { upsert: true }
    );
    if (result.upsertedCount) categoriesAdded += 1;
  }

  let added = 0;
  let updated = 0;

  for (const resource of learningResources) {
    const result = await LearningResource.updateOne(
      { slug: resource.slug },
      {
        // `active` and `validation` are owned by admins/validation, not the seed.
        $set: {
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
          source: resource.source,
          sourceUrl: resource.sourceUrl,
          attribution: `Curated via ${resource.source} and the provider’s official site.`,
          licenseNote:
            'CodeVerse stores metadata only and links to the original resource; no third-party content is copied.',
          featured: resource.featured ?? false,
          order: resource.order ?? 0,
        },
        $setOnInsert: { slug: resource.slug, active: true },
      },
      { upsert: true }
    );
    if (result.upsertedCount) added += 1;
    else updated += 1;
  }

  const total = await LearningResource.countDocuments({ active: true });
  console.log(
    `[Seed] Categories: ${learningCategories.length} (${categoriesAdded} new). ` +
      `Resources: ${added} new, ${updated} updated, ${total} active in catalogue.`
  );

  await mongoose.disconnect();
  process.exit(0);
};

seed().catch((error) => {
  console.error('[Seed] Failed:', error);
  process.exit(1);
});
