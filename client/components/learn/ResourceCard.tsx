'use client';

import Link from 'next/link';
import { Bookmark, BookmarkCheck, CheckCircle2, Clock3, ExternalLink } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/cn';
import {
  difficultyLabel,
  pricingLabel,
  progressLabel,
  type ResourceSummary,
} from '@/lib/resources';

type ResourceCardProps = {
  resource: ResourceSummary;
  onToggleBookmark?: (resource: ResourceSummary) => void;
  onToggleComplete?: (resource: ResourceSummary) => void;
  busy?: boolean;
  compact?: boolean;
};

/** One catalogue entry: metadata, external link and the learner's own state. */
export function ResourceCard({
  resource,
  onToggleBookmark,
  onToggleComplete,
  busy = false,
  compact = false,
}: ResourceCardProps) {
  const completed = resource.progress?.status === 'completed';

  return (
    <Card interactive className={cn('flex h-full flex-col p-5', compact && 'p-4')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
            {resource.subcategory || resource.category}
          </p>
          <h3 className="mt-1.5 text-[15.5px] leading-snug text-ink">
            <Link href={`/dashboard/learn/${resource.slug}`} className="hover:text-forest-deep">
              {resource.title}
            </Link>
          </h3>
          <p className="mt-1 text-[11.5px] text-ink-faint">{resource.provider}</p>
        </div>

        {onToggleBookmark ? (
          <button
            type="button"
            onClick={() => onToggleBookmark(resource)}
            disabled={busy}
            aria-pressed={resource.bookmarked}
            aria-label={resource.bookmarked ? `Remove ${resource.title} from saved` : `Save ${resource.title}`}
            className={cn(
              'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control border transition-colors',
              resource.bookmarked
                ? 'border-forest/30 bg-forest/[0.08] text-forest'
                : 'border-ink/12 text-ink-faint hover:border-ink/25 hover:text-ink',
            )}
          >
            {resource.bookmarked ? (
              <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>

      {!compact ? (
        <p className="mt-3 line-clamp-3 text-[12.5px] leading-relaxed text-ink-muted">
          {resource.description}
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-4">
        <Badge tone="outline">{difficultyLabel(resource.difficulty)}</Badge>
        <Badge tone={resource.pricing === 'paid' ? 'ink' : 'sage'}>
          {pricingLabel(resource.pricing)}
        </Badge>
        {resource.progress ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px]',
              completed
                ? 'border-forest/25 bg-forest/[0.07] text-forest-deep'
                : 'border-ink/12 bg-ivory-warm/60 text-ink-muted',
            )}
          >
            {completed ? (
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Clock3 className="h-3 w-3" aria-hidden="true" />
            )}
            {progressLabel(resource.progress)}
          </span>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-ink/10 pt-3">
        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-forest hover:text-forest-deep hover:underline underline-offset-4"
        >
          Open resource
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>

        <div className="flex items-center gap-2">
          {onToggleComplete ? (
            <button
              type="button"
              onClick={() => onToggleComplete(resource)}
              disabled={busy}
              className={cn(
                'inline-flex items-center gap-1 rounded-control px-2 py-1 text-[11.5px] transition-colors',
                completed
                  ? 'bg-forest text-ivory-warm hover:bg-forest-deep'
                  : 'text-ink-muted hover:bg-ink/[0.05] hover:text-ink',
              )}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {completed ? 'Completed' : 'Mark complete'}
            </button>
          ) : null}
          <Link
            href={`/dashboard/learn/${resource.slug}`}
            className="text-[11.5px] text-ink-faint hover:text-ink"
          >
            Details
          </Link>
        </div>
      </div>
    </Card>
  );
}
