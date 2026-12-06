'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BookmarkCheck, Filter, RefreshCw, Search, X } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ResourceCard } from '@/components/learn/ResourceCard';
import { apiFetch, ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  buildResourceQuery,
  RESOURCE_DIFFICULTIES,
  RESOURCE_PRICING,
  RESOURCES_PER_PAGE,
  type ResourceCategory,
  type ResourceListResponse,
  type ResourceSummary,
} from '@/lib/resources';

const selectClass =
  'h-10 rounded-control border border-ink/15 bg-ivory-warm/70 px-3 text-[12.5px] text-ink-soft focus:border-forest focus:outline-none';

function LearnContent() {
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get('category') ?? 'all';
  const [categories, setCategories] = useState<ResourceCategory[]>([]);
  const [items, setItems] = useState<ResourceSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [category, setCategory] = useState(requestedCategory);
  const [difficulty, setDifficulty] = useState('all');
  const [pricing, setPricing] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoriesError, setCategoriesError] = useState('');
  const [busySlug, setBusySlug] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [category, difficulty, pricing, debouncedSearch]);

  useEffect(() => {
    setCategory(requestedCategory);
  }, [requestedCategory]);

  const loadCategories = useCallback(async () => {
    setCategoriesError('');
    try {
      const response = await apiFetch<{ categories: ResourceCategory[] }>(
        '/resources/categories'
      );
      setCategories(response.categories ?? []);
    } catch (err) {
      setCategories([]);
      setCategoriesError(
        err instanceof ApiError ? err.message : 'Could not load learning categories. Please retry.'
      );
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = buildResourceQuery({
        q: debouncedSearch,
        category,
        difficulty,
        pricing,
        page,
        limit: RESOURCES_PER_PAGE,
      });
      const response = await apiFetch<ResourceListResponse>(`/resources?${query}`);
      setItems(response.items ?? []);
      setTotal(response.total ?? 0);
      setPages(response.pages ?? 1);
    } catch (err) {
      setItems([]);
      setError(
        err instanceof ApiError ? err.message : 'Could not load learning resources. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, category, difficulty, pricing, page]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleBookmark = async (resource: ResourceSummary) => {
    setBusySlug(resource.slug);
    const nextSaved = !resource.bookmarked;
    try {
      await apiFetch(`/resources/${resource.slug}/bookmark`, {
        method: nextSaved ? 'POST' : 'DELETE',
      });
      setItems((current) =>
        current.map((item) =>
          item.slug === resource.slug ? { ...item, bookmarked: nextSaved } : item
        )
      );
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
      const response = await apiFetch<{
        progress: ResourceSummary['progress'];
      }>(`/resources/${resource.slug}/progress`, {
        method: 'PUT',
        body: JSON.stringify({ status: completed ? 'started' : 'completed' }),
      });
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

  const activeFilters =
    (category !== 'all' ? 1 : 0) +
    (difficulty !== 'all' ? 1 : 0) +
    (pricing !== 'all' ? 1 : 0) +
    (debouncedSearch ? 1 : 0);

  const resetFilters = () => {
    setCategory('all');
    setDifficulty('all');
    setPricing('all');
    setSearch('');
  };

  return (
    <div className="space-y-7">
        <PageHeader
          eyebrow="Explore & learn"
          title="Learning resources"
          description="Curated roadmaps, documentation, courses and books from official sources and the awesome lists. Every entry links to the original resource."
          actions={
            <Button href="/dashboard/learn/saved" variant="secondary" size="sm">
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Saved & progress
            </Button>
          }
        />

        <div className="space-y-4">
          {categoriesError ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-card border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-[13px] text-[var(--color-danger)]">{categoriesError}</p>
              <Button type="button" variant="secondary" size="sm" onClick={loadCategories}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry categories
              </Button>
            </div>
          ) : null}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
                aria-hidden="true"
              />
              <label htmlFor="resource-search" className="sr-only">
                Search learning resources
              </label>
              <input
                id="resource-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search Python, algorithms, LLMs…"
                className="control h-10 pl-9 text-[13px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
              <label htmlFor="difficulty-filter" className="sr-only">
                Filter by difficulty
              </label>
              <select
                id="difficulty-filter"
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value)}
                className={selectClass}
              >
                <option value="all">All levels</option>
                {RESOURCE_DIFFICULTIES.map((level) => (
                  <option key={level} value={level}>
                    {level.charAt(0).toUpperCase() + level.slice(1)}
                  </option>
                ))}
              </select>

              <label htmlFor="pricing-filter" className="sr-only">
                Filter by cost
              </label>
              <select
                id="pricing-filter"
                value={pricing}
                onChange={(event) => setPricing(event.target.value)}
                className={selectClass}
              >
                <option value="all">Any cost</option>
                {RESOURCE_PRICING.map((option) => (
                  <option key={option} value={option}>
                    {option === 'freemium' ? 'Free to audit' : option === 'paid' ? 'Paid' : 'Free'}
                  </option>
                ))}
              </select>

              {activeFilters > 0 ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 rounded-control px-2.5 py-2 text-[12px] text-ink-muted hover:bg-ink/[0.05] hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear ({activeFilters})
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex gap-1 overflow-x-auto border-b border-ink/10 pb-3">
            <button
              type="button"
              aria-pressed={category === 'all'}
              onClick={() => setCategory('all')}
              className={cn(
                'shrink-0 rounded-control px-3 py-2 text-[12.5px] transition-colors',
                category === 'all'
                  ? 'bg-forest text-ivory-warm'
                  : 'text-ink-muted hover:bg-ink/[0.05] hover:text-ink'
              )}
            >
              All resources
            </button>
            {categories.map((entry) => (
              <button
                key={entry.slug}
                type="button"
                aria-pressed={category === entry.slug}
                onClick={() => setCategory(entry.slug)}
                className={cn(
                  'shrink-0 rounded-control px-3 py-2 text-[12.5px] transition-colors',
                  category === entry.slug
                    ? 'bg-forest text-ivory-warm'
                    : 'text-ink-muted hover:bg-ink/[0.05] hover:text-ink'
                )}
              >
                {entry.name}
                <span className="ml-1.5 text-[10.5px] opacity-70">{entry.count}</span>
              </button>
            ))}
          </div>
        </div>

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

        {!error ? (
          <p className="text-[12px] text-ink-faint" role="status">
            {loading ? 'Loading catalogue…' : `${total} resources · page ${page} of ${pages}`}
          </p>
        ) : null}

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((row) => (
              <div key={row} className="h-56 animate-pulse rounded-card bg-ink/[0.06]" />
            ))}
          </div>
        ) : items.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((resource) => (
              <ResourceCard
                key={resource.slug}
                resource={resource}
                busy={busySlug === resource.slug}
                onToggleBookmark={toggleBookmark}
                onToggleComplete={toggleComplete}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Search}
            title="No resources match those filters"
            description="Try a broader search, another difficulty, or clear the filters to see the whole catalogue."
            action={
              <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                Clear filters
              </Button>
            }
          />
        )}

        {pages > 1 && !loading ? (
          <div className="flex items-center justify-between gap-3 border-t border-ink/10 pt-5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
              {page} / {pages}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage((current) => Math.min(pages, current + 1))}
            >
              Next
            </Button>
          </div>
        ) : null}

        {categories.length > 0 ? (
          <Card tone="quiet" className="p-5">
            <p className="text-[12px] leading-relaxed text-ink-muted">
              Sources are credited on every resource page. Catalogue metadata is curated from{' '}
              <a
                href="https://github.com/sindresorhus/awesome"
                target="_blank"
                rel="noopener noreferrer"
                className="text-forest hover:underline underline-offset-4"
              >
                sindresorhus/awesome
              </a>{' '}
              and the lists it links to; CodeVerse never mirrors third-party content.
            </p>
          </Card>
        ) : null}
    </div>
  );
}

export default function LearnPage() {
  return (
    <DashboardLayout>
      <Suspense
        fallback={
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-56 animate-pulse rounded-card bg-ink/[0.06]" />
            ))}
          </div>
        }
      >
        <LearnContent />
      </Suspense>
    </DashboardLayout>
  );
}
