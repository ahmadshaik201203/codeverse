'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, FolderOpen, Map, RefreshCw } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ApiError } from '@/lib/api';
import { fetchMyProjects, type MyProjectsEntry } from '@/lib/progress';

const statusLabel = (status: string | null): string =>
  status === 'completed' ? 'Completed' : status === 'active' ? 'In progress' : 'Saved';

export default function MyProjectsPage() {
  const [entries, setEntries] = useState<MyProjectsEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchMyProjects();
      setEntries(response.enrollments ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load your projects. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <DashboardLayout>
      <div className="space-y-7">
        <PageHeader
          eyebrow="My journey"
          title="My projects"
          description="Projects you have started, with progress saved from your blueprint roadmap."
          actions={
            <Button href="/dashboard/projects" variant="secondary">
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              Browse projects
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
          <div className="grid gap-4 sm:grid-cols-2">
            {[1, 2].map((row) => (
              <div key={row} className="h-44 animate-pulse rounded-card bg-ink/[0.06]" />
            ))}
          </div>
        ) : error ? null : entries.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="You have not started a project yet"
            description="Open any project, generate its blueprint, and it will appear here with saved progress."
            action={
              <Button href="/dashboard/projects" variant="secondary" size="sm">
                Browse the project library
              </Button>
            }
            className="py-14"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {entries.map((entry) => (
              <Card key={entry.project._id} className="flex flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={entry.enrollment.status === 'completed' ? 'sage' : 'outline'}>
                    {statusLabel(entry.enrollment.status)}
                  </Badge>
                  <span className="font-mono text-[10.5px] text-ink-faint">
                    {entry.project.difficulty}
                  </span>
                </div>

                <h3 className="mt-4 font-serif text-[18px] leading-snug tracking-[-0.01em] text-ink">
                  {entry.project.title}
                </h3>

                <div className="mt-4 flex items-baseline justify-between gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                    Roadmap progress
                  </span>
                  <span className="font-mono text-[11px] text-forest">
                    {entry.progress.total > 0
                      ? `${entry.progress.percent}% · ${entry.progress.completed}/${entry.progress.total}`
                      : 'No blueprint yet'}
                  </span>
                </div>
                <div className="mt-2 h-[4px] overflow-hidden rounded-full bg-ink/10">
                  <div
                    className="h-full rounded-full bg-forest/75 transition-[width] duration-300"
                    style={{ width: `${entry.progress.percent}%` }}
                  />
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-ink/10 pt-3">
                  <Button
                    href={`/dashboard/roadmap?project=${entry.project.slug}`}
                    variant="secondary"
                    size="sm"
                  >
                    <Map className="h-3.5 w-3.5" aria-hidden="true" />
                    {entry.hasBlueprint ? 'Continue roadmap' : 'Open roadmap'}
                  </Button>
                  <Button href={`/projects/${entry.project.slug}/blueprint`} variant="ghost" size="sm">
                    Blueprint
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
