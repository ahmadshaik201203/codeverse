'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, CheckCircle2, Clock3, RefreshCw } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ResourceCard } from '@/components/learn/ResourceCard';
import { apiFetch, ApiError } from '@/lib/api';
import type { ResourceSummary } from '@/lib/resources';

export default function SavedResourcesPage() {
  const [items, setItems] = useState<ResourceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busySlug, setBusySlug] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<{ count: number; items: ResourceSummary[] }>(
        '/resources/bookmarks'
      );
      setItems(response.items ?? []);
    } catch (err) {
      setItems([]);
      setError(
        err instanceof ApiError ? err.message : 'Could not load your saved resources right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleBookmark = async (resource: ResourceSummary) => {
    setBusySlug(resource.slug);
    try {
      await apiFetch(`/resources/${resource.slug}/bookmark`, { method: 'DELETE' });
      setItems((current) => current.filter((item) => item.slug !== resource.slug));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update your saved resources.');
    } finally {
      setBusySlug('');
    }
  };

  const toggleComplete = async (resource: ResourceSummary) => {
    setBusySlug(resource.slug);
    const completed = resource.progress?.status === 'completed';
    try {
      const response = await apiFetch<{ progress: ResourceSummary['progress'] }>(
        `/resources/${resource.slug}/progress`,
        { method: 'PUT', body: JSON.stringify({ status: completed ? 'started' : 'completed' }) }
      );
      setItems((current) =>
        current.map((item) =>
          item.slug === resource.slug ? { ...item, progress: response.progress } : item
        )
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update your progress.');
    } finally {
      setBusySlug('');
    }
  };

  const groups = useMemo(
    () => ({
      inProgress: items.filter((item) => item.progress?.status === 'started'),
      completed: items.filter((item) => item.progress?.status === 'completed'),
      notStarted: items.filter((item) => !item.progress),
    }),
    [items]
  );

  const renderGroup = (
    title: string,
    description: string,
    group: ResourceSummary[],
    icon: React.ReactNode
  ) => {
    if (group.length === 0) return null;
    return (
      <section className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-[19px] text-ink">
            {icon}
            {title}
            <span className="font-mono text-[11px] text-ink-faint">({group.length})</span>
          </h2>
          <p className="mt-1 text-[12.5px] text-ink-muted">{description}</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {group.map((resource) => (
            <ResourceCard
              key={resource.slug}
              resource={resource}
              busy={busySlug === resource.slug}
              onToggleBookmark={toggleBookmark}
              onToggleComplete={toggleComplete}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <DashboardLayout>
      <div className="space-y-7">
        <PageHeader
          eyebrow="Explore & learn"
          title="Saved resources & progress"
          description="Everything you bookmarked, plus the resources you started or finished. Progress is yours alone — it is never shared or seeded."
          actions={
            <Button href="/dashboard/learn" variant="secondary" size="sm">
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              Browse catalogue
            </Button>
          }
        />

        {error ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-card border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-[13px] text-[var(--color-danger)]">{error}</p>
            <Button type="button" variant="secondary" size="sm" onClick={load}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-52 animate-pulse rounded-card bg-ink/[0.06]" />
            ))}
          </div>
        ) : items.length === 0 && !error ? (
          <EmptyState
            icon={Bookmark}
            title="Nothing saved yet"
            description="Save a resource from the catalogue to keep it here, then mark it in progress or complete as you work through it."
            action={
              <Button href="/dashboard/learn" size="sm">
                Explore resources
              </Button>
            }
          />
        ) : (
          <div className="space-y-8">
            {renderGroup(
              'In progress',
              'Started but not finished yet.',
              groups.inProgress,
              <Clock3 className="h-4 w-4 text-forest" aria-hidden="true" />
            )}
            {renderGroup(
              'Completed',
              'Resources you marked as finished.',
              groups.completed,
              <CheckCircle2 className="h-4 w-4 text-forest" aria-hidden="true" />
            )}
            {renderGroup(
              'Saved for later',
              'Bookmarked, not started.',
              groups.notStarted,
              <BookmarkCheck className="h-4 w-4 text-forest" aria-hidden="true" />
            )}
          </div>
        )}

        <Card tone="quiet" className="p-5">
          <p className="text-[12px] leading-relaxed text-ink-muted">
            Completion here tracks your own study of an external resource. It is separate from project
            roadmap progress and never awards XP.
          </p>
        </Card>
      </div>
    </DashboardLayout>
  );
}
