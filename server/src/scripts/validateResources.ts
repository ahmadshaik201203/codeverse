import dns from 'dns';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { learningResources } from '../data/learningResources';
import { LearningResource, type IResourceValidation } from '../models/LearningResource';

/**
 * Checks every catalogue URL against its live origin.
 *
 * `npm run validate:resources` prints a summary and the failures, then (when a
 * database is reachable) stores the result on each resource so the admin view
 * can show what was last checked. A site that answers 403/429 to an automated
 * client is reported as `blocked`, never as reachable.
 */

dotenv.config();

// Some machines resolve through a local stub that refuses SRV queries, which
// breaks `mongodb+srv://` URLs. Use public resolvers, exactly as db.ts does.
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  // Non-fatal: some environments forbid changing DNS servers.
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 CodeVerse-ResourceValidator/1.0';
const TIMEOUT_MS = 20_000;
const CONCURRENCY = 8;

interface CheckResult {
  slug: string;
  url: string;
  status: number | null;
  state: IResourceValidation['status'];
  error?: string;
}

const checkOne = async (slug: string, url: string): Promise<CheckResult> => {
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (response.status >= 200 && response.status < 400) {
      return { slug, url, status: response.status, state: 'reachable' };
    }
    if (response.status === 401 || response.status === 403 || response.status === 429) {
      return { slug, url, status: response.status, state: 'blocked' };
    }
    return { slug, url, status: response.status, state: 'unreachable' };
  } catch (error) {
    return {
      slug,
      url,
      status: null,
      state: 'unreachable',
      error: error instanceof Error ? error.message : 'unknown error',
    };
  }
};

const runPool = async (items: Array<{ slug: string; url: string }>): Promise<CheckResult[]> => {
  const results: CheckResult[] = [];
  let cursor = 0;

  const worker = async (): Promise<void> => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      const item = items[index];
      if (!item) return;
      results.push(await checkOne(item.slug, item.url));
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return results;
};

const main = async (): Promise<void> => {
  const items = learningResources.map((resource) => ({ slug: resource.slug, url: resource.url }));
  console.log(`[Validate] Checking ${items.length} catalogue URLs …`);

  const results = await runPool(items);
  const reachable = results.filter((result) => result.state === 'reachable');
  const blocked = results.filter((result) => result.state === 'blocked');
  const unreachable = results.filter((result) => result.state === 'unreachable');

  console.log(
    `[Validate] reachable ${reachable.length} · blocked ${blocked.length} · unreachable ${unreachable.length}`
  );

  for (const failure of [...blocked, ...unreachable]) {
    console.log(`  ${failure.state} ${failure.status ?? '-'} ${failure.slug} → ${failure.url}`);
  }

  if (process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      const checkedAt = new Date();
      for (const result of results) {
        await LearningResource.updateOne(
          { slug: result.slug },
          {
            $set: {
              'validation.status': result.state,
              'validation.httpStatus': result.status,
              'validation.checkedAt': checkedAt,
            },
          }
        );
      }
      console.log('[Validate] Stored validation results in MongoDB.');
      await mongoose.disconnect();
    } catch (error) {
      console.warn(
        '[Validate] Could not store results in MongoDB:',
        error instanceof Error ? error.message : error
      );
    }
  }

  if (unreachable.length > 0) {
    console.log('[Validate] Rejected resources must be removed or replaced in the catalogue.');
    process.exitCode = 1;
  }
};

main().catch((error) => {
  console.error('[Validate] Failed:', error);
  process.exit(1);
});
