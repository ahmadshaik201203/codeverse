'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ResourceCard } from '@/components/learn/ResourceCard';
import { apiFetch, ApiError } from '@/lib/api';
import {
  difficultyLabel,
  formatLabel,
  pricingLabel,
  progressLabel,
  type ResourceDetail as ResourceDetailType,
  type ResourceSummary,
} from '@/lib/resources';

interface DetailResponse {
  resource: ResourceDetailType;
  related: ResourceSummary[];
}

export default function ResourceDetailPage() {
  const params = useParams();
  const slug = String(params.slug ?? '');

  const [data, setData] = useState<DetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<DetailResponse>(`/resources/${slug}`);
      setData(response);
    } catch (err) {
      setData(null);
      setError(
        err instanceof ApiError ? err.message : 'Could not load this resource. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  const resource = data?.resource;

  const toggleBookmark = async () => {
    if (!resource) return;
    setBusy(true);
    setActionError('');
    try {
      const next = !resource.bookmarked;
      await apiFetch(`/resources/${resource.slug}/bookmark`, {
        method: next ? 'POST' : 'DELETE',
      });
      setData((current) =>
        current ? { ...current, resource: { ...current.resource, bookmarked: next } } : current
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not update this bookmark.');
    } finally {
      setBusy(false);
    }
  };

  const setProgress = async (status: 'started' | 'completed') => {
    if (!resource) return;
    setBusy(true);
    setActionError('');
    try {
      const response = await apiFetch<{ progress: ResourceSummary['progress'] }>(
        `/resources/${resource.slug}/progress`,
        { method: 'PUT', body: JSON.stringify({ status }) }
      );
      setData((current) =>
        current ? { ...current, resource: { ...current.resource, progress: response.progress } } : current
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not save your progress.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="h-4 w-32 animate-pulse rounded bg-ink/10" />
          <div className="h-48 animate-pulse rounded-card bg-ink/[0.06]" />
          <div className="h-64 animate-pulse rounded-card bg-ink/[0.06]" />
        </div>
      </DashboardLayout>
    );
  }

  if (error || !resource) {
    return (
      <DashboardLayout>
        <EmptyState
          icon={Info}
          title="Resource unavailable"
          description={error || 'This resource may have been archived.'}
          action={
            <Button href="/dashboard/learn" variant="secondary" size="sm">
              Back to Explore & learn
            </Button>
          }
        />
      </DashboardLayout>
    );
  }

  const completed = resource.progress?.status === 'completed';

  return (
    <DashboardLayout>
      <div className="space-y-7">
        <Link
          href="/dashboard/learn"
          className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Explore & learn
        </Link>

        <header className="border-b border-ink/10 pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="outline">{formatLabel(resource.format)}</Badge>
            <Badge tone="sage">{difficultyLabel(resource.difficulty)}</Badge>
            <Badge tone={resource.pricing === 'paid' ? 'ink' : 'outline'}>
              {pricingLabel(resource.pricing)}
            </Badge>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
              {resource.subcategory || resource.category}
            </span>
          </div>

          <h1 className="mt-3 text-2xl leading-tight tracking-[-0.02em] text-ink sm:text-[2rem]">
            {resource.title}
          </h1>
          <p className="mt-2 text-[13px] text-ink-faint">Provided by {resource.provider}</p>
          <p className="mt-4 max-w-3xl text-[14px] leading-relaxed text-ink-muted">
            {resource.description}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={toggleBookmark}
              disabled={busy}
              aria-pressed={resource.bookmarked}
            >
              {resource.bookmarked ? (
                <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {resource.bookmarked ? 'Saved' : 'Save resource'}
            </Button>

            {resource.progress ? (
              <Button
                type="button"
                size="sm"
                variant={completed ? 'secondary' : 'primary'}
                onClick={() => setProgress(completed ? 'started' : 'completed')}
                disabled={busy}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {completed ? 'Completed — reopen' : 'Mark complete'}
              </Button>
            ) : (
              <Button type="button" size="sm" onClick={() => setProgress('started')} disabled={busy}>
                Start learning
              </Button>
            )}

            <Button
              href={resource.url}
              size="sm"
              target="_blank"
              rel="noopener noreferrer"
              className="gap-1.5"
            >
              Open original resource
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>

          {actionError ? (
            <p role="alert" className="mt-3 text-[12.5px] text-[var(--color-danger)]">
              {actionError}
            </p>
          ) : null}
        </header>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="p-6 lg:col-span-2">
            <h2 className="font-serif text-[18px] text-ink">About this resource</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {[
                ['Category', resource.category.replace(/-/g, ' ')],
                ['Topic', resource.subcategory],
                ['Difficulty', difficultyLabel(resource.difficulty)],
                ['Cost', pricingLabel(resource.pricing)],
                ['Format', formatLabel(resource.format)],
                ['Provider', resource.provider],
                ['Your progress', progressLabel(resource.progress)],
                [
                  'Completed on',
                  resource.progress?.completedAt
                    ? new Date(resource.progress.completedAt).toLocaleDateString()
                    : '—',
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    {label}
                  </dt>
                  <dd className="mt-0.5 text-[13px] capitalize text-ink-soft">{value}</dd>
                </div>
              ))}
            </dl>

            {resource.tags.length > 0 ? (
              <div className="mt-5 flex flex-wrap gap-1.5 border-t border-ink/10 pt-4">
                {resource.tags.map((tag) => (
                  <Badge key={tag} tone="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
            ) : null}
          </Card>

          <Card className="p-6">
            <h2 className="flex items-center gap-2 font-serif text-[17px] text-ink">
              <ShieldCheck className="h-4 w-4 text-forest" aria-hidden="true" />
              Source & attribution
            </h2>
            <p className="mt-3 text-[12.5px] leading-relaxed text-ink-muted">
              {resource.attribution || `Listed via ${resource.source}.`}
            </p>
            {resource.sourceUrl ? (
              <a
                href={resource.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[12px] text-forest hover:underline underline-offset-4"
              >
                {resource.source}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : null}
            <p className="mt-4 border-t border-ink/10 pt-3 text-[11.5px] leading-relaxed text-ink-faint">
              {resource.licenseNote}
            </p>
            <p className="mt-2 text-[11px] text-ink-faint">
              Link checked:{' '}
              {resource.lastVerifiedAt
                ? new Date(resource.lastVerifiedAt).toLocaleDateString()
                : 'not yet verified against the live site'}
            </p>
            <Button
              href="/dashboard/learn/saved"
              variant="secondary"
              size="sm"
              fullWidth
              className="mt-4"
            >
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              View saved resources
            </Button>
          </Card>
        </div>

        {data && data.related.length > 0 ? (
          <section aria-labelledby="related-heading" className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <h2 id="related-heading" className="font-serif text-[19px] text-ink">
                Related resources
              </h2>
              <button
                type="button"
                onClick={load}
                className="inline-flex items-center gap-1.5 text-[11.5px] text-ink-muted hover:text-ink"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Refresh
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {data.related.map((item) => (
                <ResourceCard key={item.slug} resource={item} compact />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
