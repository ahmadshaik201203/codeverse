'use client';

import React, { useCallback, useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ApiError } from '@/lib/api';
import {
  fetchJobListings,
  type IntegrationMeta,
  type JobListing,
} from '@/lib/integrations';
import { Briefcase, ExternalLink, MapPin, RefreshCw, Wifi } from 'lucide-react';

const ROLES = [
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
  { value: 'full stack', label: 'Full stack' },
  { value: 'data', label: 'Data' },
  { value: 'devops', label: 'DevOps' },
  { value: 'machine learning', label: 'AI & ML' },
];

const formatPosted = (value: string): string => {
  if (!value) return '';
  const posted = new Date(value);
  if (Number.isNaN(posted.getTime())) return '';

  const days = Math.floor((Date.now() - posted.getTime()) / 86_400_000);
  if (days <= 0) return 'Posted today';
  if (days === 1) return 'Posted yesterday';
  if (days < 30) return `Posted ${days} days ago`;
  return `Posted ${posted.toLocaleDateString()}`;
};

export default function CareerReadinessPage() {
  const [role, setRole] = useState(ROLES[0].value);
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [meta, setMeta] = useState<IntegrationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetchJobListings(role, 9);
      setJobs(response.data ?? []);
      setMeta(response.meta ?? null);
    } catch (err) {
      setJobs([]);
      setMeta(null);
      setError(err instanceof ApiError ? err.message : 'Could not load job listings right now.');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  const activeLabel = ROLES.find((option) => option.value === role)?.label ?? role;

  return (
    <DashboardLayout>
      <div className="space-y-7">
        <PageHeader
          eyebrow="Career"
          title="Career readiness"
          description="Live developer roles from the Arbeitnow job board, matched to the track you are preparing for. Applications happen on the employer's own listing."
          actions={<Badge tone="outline">Live listings</Badge>}
        />

        <div
          className="flex flex-wrap gap-1 border-b border-ink/10 pb-4"
          role="group"
          aria-label="Filter roles by track"
        >
          {ROLES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={role === option.value}
              onClick={() => setRole(option.value)}
              className={
                role === option.value
                  ? 'rounded-control bg-forest px-3.5 py-2 text-[12.5px] text-ivory-warm'
                  : 'rounded-control px-3.5 py-2 text-[12.5px] text-ink-muted transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink'
              }
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12.5px] text-ink-muted">
            {meta ? `Showing ${meta.count} roles` : 'Open roles'} for{' '}
            {activeLabel.toLowerCase()} · the board is updated daily
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={load}
            disabled={loading}
            aria-label="Refresh job listings"
          >
            <RefreshCw
              className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-48 animate-pulse rounded-card bg-ink/[0.06]" />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            tone="error"
            icon={Briefcase}
            title="Job listings unavailable"
            description={error}
            action={
              <Button type="button" variant="secondary" size="sm" onClick={load}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </Button>
            }
          />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title={`No ${activeLabel.toLowerCase()} roles right now`}
            description="The board has no matching listing at the moment. Try another track — new roles are published daily."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRole(ROLES[0].value)}
              >
                Show {ROLES[0].label}
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <li key={job.id}>
                <Card interactive className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-serif text-[17px] leading-snug tracking-[-0.01em] text-ink">
                        {job.title}
                      </h2>
                      <p className="mt-1 truncate text-[12.5px] text-ink-soft">{job.company}</p>
                    </div>
                    {job.remote ? (
                      <Badge tone="sage">
                        <Wifi className="h-3 w-3" aria-hidden="true" />
                        Remote
                      </Badge>
                    ) : null}
                  </div>

                  <p className="mt-3 line-clamp-3 flex-1 text-[12.5px] leading-relaxed text-ink-muted">
                    {job.excerpt || 'No summary was provided for this listing.'}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[11.5px] text-ink-faint">
                    {job.location ? (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {job.location}
                      </span>
                    ) : null}
                    {job.postedAt ? <span>{formatPosted(job.postedAt)}</span> : null}
                  </div>

                  {job.tags.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {job.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-ink/10 px-2 py-0.5 font-mono text-[10px] text-ink-faint"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <a
                    href={job.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-4 flex items-center justify-between border-t border-ink/10 pt-3.5 text-[12.5px] font-medium text-forest transition-colors hover:text-forest-deep"
                  >
                    View role on Arbeitnow
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </Card>
              </li>
            ))}
          </ul>
        )}

        <p className="border-t border-ink/10 pt-4 text-[11.5px] leading-relaxed text-ink-faint">
          Listings come from the Arbeitnow job board and always link to the original posting.
          CodeVerse does not endorse, vet or guarantee any role, salary or employer.
        </p>
      </div>
    </DashboardLayout>
  );
}
