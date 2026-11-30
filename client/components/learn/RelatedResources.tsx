'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, BookOpen } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { apiFetch } from '@/lib/api';

/** The subset `/resources/recommended` returns. */
interface RecommendedResource {
  slug: string;
  title: string;
  description: string;
  category: string;
  subcategory: string;
  difficulty: string;
  pricing: 'free' | 'freemium' | 'paid';
  provider: string;
  url: string;
  tags: string[];
}

type RelatedResourcesProps = {
  /** CodeVerse domain slug; the server maps it to relevant catalogue tags. */
  domain?: string;
  /** Milestone or technology keywords. */
  q?: string;
  /** Restrict picks to one catalogue category, e.g. `interview-prep`. */
  category?: string;
  title?: string;
  description?: string;
  limit?: number;
};

const buildQuery = (props: RelatedResourcesProps): string => {
  const params = new URLSearchParams();
  if (props.domain) params.set('domain', props.domain);
  if (props.q) params.set('q', props.q);
  if (props.category) params.set('category', props.category);
  params.set('limit', String(props.limit ?? 3));
  return params.toString();
};

/**
 * Shows catalogue resources that match the current learning context.
 *
 * It renders nothing when the server has no genuine match — no filler
 * recommendations are invented on the client.
 */
export function RelatedResources({
  domain,
  q,
  category,
  title = 'Resources for this step',
  description,
  limit = 3,
}: RelatedResourcesProps) {
  const [items, setItems] = useState<RecommendedResource[]>([]);
  const [loading, setLoading] = useState(true);

  const query = buildQuery({ domain, q, category, limit });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      try {
        const response = await apiFetch<{ items: RecommendedResource[] }>(
          `/resources/recommended?${query}`
        );
        if (!cancelled) setItems(response.items ?? []);
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [query]);

  if (loading) {
    return (
      <Card className="p-5">
        <div className="h-3 w-32 animate-pulse rounded bg-ink/10" />
        <div className="mt-4 space-y-3">
          <div className="h-10 animate-pulse rounded bg-ink/[0.06]" />
          <div className="h-10 animate-pulse rounded bg-ink/[0.06]" />
        </div>
      </Card>
    );
  }

  if (items.length === 0) return null;

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-[17px] text-ink">
            <BookOpen className="h-4 w-4 text-forest" aria-hidden="true" />
            {title}
          </h2>
          {description ? (
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">{description}</p>
          ) : null}
        </div>
        <Link
          href={category ? `/dashboard/learn?category=${category}` : '/dashboard/learn'}
          className="shrink-0 text-[11.5px] text-forest hover:underline underline-offset-4"
        >
          Explore all
        </Link>
      </div>

      <ul className="mt-4 divide-y divide-ink/10">
        {items.map((item) => (
          <li key={item.slug} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/dashboard/learn/${item.slug}`}
                  className="text-[13.5px] leading-snug text-ink hover:text-forest-deep"
                >
                  {item.title}
                </Link>
                <p className="mt-0.5 text-[11.5px] text-ink-faint">
                  {item.provider} · {item.difficulty}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {item.pricing === 'paid' ? <Badge tone="outline">Paid</Badge> : null}
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${item.title} in a new tab`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-control border border-ink/12 text-ink-faint hover:border-ink/25 hover:text-ink"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
