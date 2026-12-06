'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  ChevronRight,
  Layers,
  Map,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { RelatedResources } from '@/components/learn/RelatedResources';
import { cn } from '@/lib/cn';
import { ApiError } from '@/lib/api';
import {
  completeRoadmapTask,
  fetchMyProjects,
  fetchRoadmap,
  type MyProjectsEntry,
  type RoadmapResponse,
} from '@/lib/progress';

function RoadmapContent() {
  const params = useSearchParams();
  const selectedSlug = params.get('project') ?? '';

  const [entries, setEntries] = useState<MyProjectsEntry[]>([]);
  const [data, setData] = useState<RoadmapResponse | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setError('');
    try {
      const response = await fetchMyProjects();
      setEntries(response.enrollments ?? []);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load your projects. Please try again.'
      );
    } finally {
      setListLoading(false);
    }
  }, []);

  const loadRoadmap = useCallback(async (slug: string) => {
    setRoadmapLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await fetchRoadmap(slug);
      setData(response);
    } catch (err) {
      setData(null);
      setError(
        err instanceof ApiError ? err.message : 'Could not load this roadmap. Please try again.'
      );
    } finally {
      setRoadmapLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedSlug) {
      loadRoadmap(selectedSlug);
    } else {
      setData(null);
    }
  }, [selectedSlug, loadRoadmap]);

  const complete = async (phaseIndex: number, taskIndex: number) => {
    if (!data || pending) return;
    const key = `${phaseIndex}:${taskIndex}`;
    setPending(key);
    setError('');
    setNotice('');

    try {
      const result = await completeRoadmapTask(data.project.slug || data.project._id, phaseIndex, taskIndex);

      setData((current) => {
        if (!current) return current;
        const roadmap =
          result.roadmap ??
          current.roadmap.map((phase) =>
            phase.phaseIndex === phaseIndex
              ? {
                  ...phase,
                  tasks: phase.tasks.map((task) =>
                    task.taskIndex === taskIndex ? { ...task, completed: true } : task
                  ),
                }
              : phase
          );
        return {
          ...current,
          roadmap,
          progress: result.progress,
          enrollment: { ...current.enrollment, status: result.status, startedAt: current.enrollment.startedAt },
          enrolled: true,
        };
      });

      if (result.duplicate) {
        setNotice('That task was already completed.');
      } else if (result.completedProject) {
        setNotice(
          'Project completed! A “Project finisher” badge was added to your profile. XP comes only from verified submissions.'
        );
      } else {
        setNotice('Task saved. XP comes only from verified submissions.');
      }

      loadList();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not save that task. Please try again.'
      );
    } finally {
      setPending(null);
    }
  };

  if (listLoading && !selectedSlug) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-card bg-ink/[0.06]" />
        <div className="h-64 animate-pulse rounded-card bg-ink/[0.06]" />
      </div>
    );
  }

  if (!selectedSlug) {
    return (
      <div className="space-y-7">
        <PageHeader
          eyebrow="My journey"
          title="Active roadmap"
          description="Pick a project to continue its blueprint roadmap. Every tick is saved to your account."
        />

        {error ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-card border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-[13px] text-[var(--color-danger)]">{error}</p>
            <Button type="button" variant="secondary" size="sm" onClick={loadList}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {error ? null : entries.length === 0 ? (
          <EmptyState
            icon={Map}
            title="No active roadmap yet"
            description="Start a project, generate its AI blueprint, and its phases become your roadmap here."
            action={
              <Button href="/dashboard/projects" variant="secondary" size="sm">
                Choose a project
              </Button>
            }
            className="py-14"
          />
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <li key={entry.project._id}>
                <Card interactive className="p-5">
                  <Link
                    href={`/dashboard/roadmap?project=${entry.project.slug}`}
                    className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge tone={entry.enrollment.status === 'completed' ? 'sage' : 'outline'}>
                          {entry.enrollment.status === 'completed' ? 'Completed' : 'In progress'}
                        </Badge>
                        <span className="font-mono text-[10.5px] text-ink-faint">
                          {entry.project.difficulty}
                        </span>
                      </div>
                      <h2 className="mt-2 truncate font-serif text-[18px] text-ink">
                        {entry.project.title}
                      </h2>
                      <p className="mt-1 font-mono text-[10.5px] text-ink-faint">
                        {entry.hasBlueprint
                          ? `${entry.progress.completed}/${entry.progress.total} tasks · ${entry.progress.percent}%`
                          : 'Blueprint not generated yet'}
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-[12.5px] text-forest">
                      Open roadmap
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (roadmapLoading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-card bg-ink/[0.06]" />
        {[1, 2].map((row) => (
          <div key={row} className="h-48 animate-pulse rounded-card bg-ink/[0.06]" />
        ))}
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        tone="error"
        title="Roadmap could not be loaded"
        description={error || 'This roadmap is not available right now.'}
        action={
          <Button type="button" variant="secondary" size="sm" onClick={() => loadRoadmap(selectedSlug)}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </Button>
        }
        className="mt-10 py-16"
      />
    );
  }

  return (
    <div className="space-y-7 pb-12">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] text-ink-faint">
        <Link href="/dashboard/my-projects" className="transition-colors hover:text-ink">
          My projects
        </Link>
        <ChevronRight className="h-3 w-3" aria-hidden="true" />
        <span className="truncate text-ink-soft">{data.project.title}</span>
      </nav>

      <Card tone="strong" className="p-6 sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="sage">
            <Map className="h-3 w-3" aria-hidden="true" />
            {data.enrollment.status === 'completed' ? 'Roadmap completed' : 'Active roadmap'}
          </Badge>
          <Badge tone="outline">{data.project.difficulty}</Badge>
          {data.hasBlueprint ? (
            <Badge tone="outline">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI blueprint
            </Badge>
          ) : null}
        </div>

        <h1 className="mt-4 font-serif text-[clamp(1.6rem,3.2vw,2.2rem)] leading-[1.12] tracking-[-0.03em] text-ink">
          {data.project.title}
        </h1>

        {!data.hasBlueprint ? (
          <div className="mt-5 rounded-control border border-forest/20 bg-forest/[0.05] p-4">
            <p className="text-[13px] leading-relaxed text-ink-soft">
              This project has no saved blueprint yet, so there are no tasks to complete. Generate the
              blueprint first — tasks are validated against it.
            </p>
            <Button
              href={`/projects/${data.project.slug}/blueprint`}
              variant="secondary"
              size="sm"
              className="mt-3"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Generate blueprint
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-6 border-t border-ink/10 pt-5">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                  Implementation progress
                </span>
                <span className="font-mono text-[11px] text-forest">
                  {data.progress.percent}% · {data.progress.completed}/{data.progress.total}
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={data.progress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Implementation progress"
                className="mt-2.5 h-[5px] overflow-hidden rounded-full bg-ink/10"
              >
                <div
                  className="h-full rounded-full bg-forest transition-[width] duration-300"
                  style={{ width: `${data.progress.percent}%` }}
                />
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-ink-faint">
                Each task is saved server-side so your progress survives a refresh. Ticking a task
                awards no XP — XP and skill scores come only from AI-reviewed submissions.
              </p>
            </div>

            {notice ? (
              <p
                role="status"
                className="mt-4 flex items-start gap-2 rounded-control border border-forest/20 bg-forest/[0.06] px-3 py-2 text-[12px] text-forest-deep"
              >
                <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {notice}
              </p>
            ) : null}
            {error ? (
              <p
                role="alert"
                className="mt-4 rounded-control border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-3 py-2 text-[12px] text-[var(--color-danger)]"
              >
                {error}
              </p>
            ) : null}
          </>
        )}
      </Card>

      {data.hasBlueprint ? (
        <RelatedResources
          domain={data.project.domainSlug}
          q={data.roadmap.find((phase) => phase.tasks.some((task) => !task.completed))?.phase}
          title="Resources for your current milestone"
          description="Matched to the phase you are working on, with your domain as the fallback."
        />
      ) : null}

      {data.roadmap.map((phase) => {
        const phaseDone = phase.tasks.filter((task) => task.completed).length;
        return (
          <Card key={phase.phaseIndex} className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="flex items-center gap-3 font-serif text-[17px] leading-snug text-ink">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-forest/25 bg-forest/[0.07] font-mono text-[10.5px] text-forest">
                  {String(phase.phaseIndex + 1).padStart(2, '0')}
                </span>
                {phase.phase}
              </h2>
              <span className="shrink-0 font-mono text-[10.5px] text-ink-faint">
                {phaseDone}/{phase.tasks.length}
              </span>
            </div>

            <ul className="mt-4 space-y-2">
              {phase.tasks.map((task) => {
                const key = `${phase.phaseIndex}:${task.taskIndex}`;
                const isPending = pending === key;

                return (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => complete(phase.phaseIndex, task.taskIndex)}
                      disabled={task.completed || isPending}
                      aria-pressed={task.completed}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-control border p-3 text-left transition-colors duration-150',
                        task.completed
                          ? 'cursor-default border-forest/25 bg-forest/[0.05]'
                          : 'border-ink/10 bg-ivory-warm/45 hover:border-ink/25 hover:bg-ivory-warm/75 disabled:opacity-60'
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border',
                          task.completed
                            ? 'border-forest bg-forest text-ivory-warm'
                            : 'border-ink/30 bg-transparent'
                        )}
                      >
                        {task.completed ? <Check className="h-3 w-3" /> : null}
                      </span>
                      <span
                        className={cn(
                          'text-[12.5px] leading-relaxed',
                          task.completed ? 'text-ink-faint line-through' : 'text-ink-soft'
                        )}
                      >
                        {task.text}
                      </span>
                      {isPending ? (
                        <span className="ml-auto shrink-0 font-mono text-[10px] text-ink-faint">
                          Saving…
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}

      <div className="flex flex-wrap gap-2">
        <Button href={`/projects/${data.project.slug}/blueprint`} variant="secondary" size="sm">
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          View full blueprint
        </Button>
        <Button href="/dashboard/my-projects" variant="ghost" size="sm">
          All my projects
        </Button>
      </div>
    </div>
  );
}

export default function RoadmapPage() {
  return (
    <DashboardLayout>
      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-card bg-ink/[0.06]" />
            <div className="h-64 animate-pulse rounded-card bg-ink/[0.06]" />
          </div>
        }
      >
        <RoadmapContent />
      </Suspense>
    </DashboardLayout>
  );
}
