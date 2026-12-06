'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock2,
  Code2,
  ExternalLink,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { ProjectData } from '../../../components/ProjectCard';
import DashboardLayout from '@/components/DashboardLayout';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { StarButton } from '@/components/ui/StarButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { RelatedResources } from '@/components/learn/RelatedResources';
import { apiFetch, ApiError } from '@/lib/api';
import { fetchGithubReferences, type GithubReference } from '@/lib/integrations';
import { startProject } from '@/lib/progress';

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;

  const [project, setProject] = useState<ProjectData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [references, setReferences] = useState<GithubReference[]>([]);
  const [referencesLoading, setReferencesLoading] = useState(false);
  const [referencesError, setReferencesError] = useState('');
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');

  const handleStartProject = async () => {
    if (!project || starting) return;
    setStarting(true);
    setStartError('');
    const identifier = project.slug || project._id || projectId;
    try {
      // Server creates (or reuses) the enrolment, then the roadmap shows saved progress.
      await startProject(identifier);
      router.push(`/dashboard/roadmap?project=${identifier}`);
    } catch (err) {
      setStartError(
        err instanceof ApiError ? err.message : 'Could not start this project. Please try again.'
      );
      setStarting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const fetchProjectDetails = async () => {
      setLoading(true);
      setError('');
      setNotFound(false);
      setProject(null);
      try {
        const response = await apiFetch<{ project?: ProjectData }>(
          `/projects/${encodeURIComponent(projectId)}`
        );
        if (cancelled) return;
        if (!response.project) {
          setError('The project service returned no project details. Please try again.');
          return;
        }
        setProject(response.project);
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(
            err instanceof ApiError
              ? err.message
              : 'The project could not be loaded. Check your connection and try again.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (projectId) {
      void fetchProjectDetails();
    }

    return () => {
      cancelled = true;
    };
  }, [projectId, retryCount]);

  const primaryTechnology = project?.technologies?.[0] ?? '';

  const loadReferences = useCallback(async () => {
    if (!primaryTechnology) return;

    setReferencesLoading(true);
    setReferencesError('');

    try {
      const response = await fetchGithubReferences(primaryTechnology, 3);
      setReferences(response.data ?? []);
    } catch (err) {
      setReferences([]);
      setReferencesError(
        err instanceof ApiError ? err.message : 'Reference repositories are unavailable right now.',
      );
    } finally {
      setReferencesLoading(false);
    }
  }, [primaryTechnology]);

  useEffect(() => {
    loadReferences();
  }, [loadReferences]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="h-4 w-40 animate-pulse rounded bg-ink/10" />
          <div className="h-52 animate-pulse rounded-card bg-ink/[0.06]" />
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="h-56 animate-pulse rounded-card bg-ink/[0.06] lg:col-span-2" />
            <div className="h-56 animate-pulse rounded-card bg-ink/[0.06]" />
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (notFound) {
    return (
      <DashboardLayout>
        <EmptyState
          title="Project not found"
          description="The requested project blueprint could not be found."
          action={
            <Button href="/dashboard/projects" variant="secondary" size="sm">
              Return to project library
            </Button>
          }
          className="mt-10 py-16"
        />
      </DashboardLayout>
    );
  }

  if (error || !project) {
    return (
      <DashboardLayout>
        <EmptyState
          tone="error"
          title="Project unavailable"
          description={error || 'Project details could not be loaded.'}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          }
          className="mt-10 py-16"
        />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-7 pb-12">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] text-ink-faint">
          <Link href="/dashboard/projects" className="transition-colors hover:text-ink">
            Projects
          </Link>
          <ChevronRight className="h-3 w-3" aria-hidden="true" />
          <span className="truncate text-ink-soft">{project.title}</span>
        </nav>

        {/* Hero */}
        <Card tone="strong" className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="sage">{project.difficulty}</Badge>
            <Badge tone="outline">
              <Clock2 className="h-3 w-3" aria-hidden="true" />
              {project.estimatedTime}
            </Badge>
            <Badge tone="outline">{project.category}</Badge>
          </div>

          <h1 className="mt-5 max-w-[26ch] font-serif text-[clamp(1.9rem,4.2vw,2.9rem)] leading-[1.08] tracking-[-0.03em] text-ink">
            {project.title}
          </h1>
          <p className="mt-3 max-w-3xl text-[14.5px] leading-relaxed text-ink-muted">{project.description}</p>

          <div className="mt-7 flex flex-col gap-3 border-t border-ink/10 pt-6 sm:flex-row">
            <StarButton onClick={() => router.push(`/projects/${project.slug || project._id}/blueprint`)}>
              Launch architecture blueprint
            </StarButton>
            <Button
              type="button"
              onClick={handleStartProject}
              disabled={starting}
              variant="secondary"
              size="lg"
            >
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
              {starting ? 'Starting…' : 'Start project roadmap'}
            </Button>
            <Button
              onClick={() => router.push(`/projects/${project.slug || project._id}/workspace`)}
              variant="secondary"
              size="lg"
            >
              <Code2 className="h-4 w-4" aria-hidden="true" />
              Open workspace
            </Button>
          </div>

          {startError ? (
            <p
              role="alert"
              className="mt-3 rounded-control border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-3 py-2 text-[12px] text-[var(--color-danger)]"
            >
              {startError}
            </p>
          ) : null}
        </Card>

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-serif text-[19px] tracking-[-0.01em] text-ink">
                <Target className="h-4 w-4 text-forest" aria-hidden="true" />
                Problem statement
              </h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-ink-muted">
                {project.problemStatement ||
                  'This project simulates an engineering challenge that requires system modelling, modern interface patterns and production deployment standards.'}
              </p>
            </Card>

            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-serif text-[19px] tracking-[-0.01em] text-ink">
                <Award className="h-4 w-4 text-forest" aria-hidden="true" />
                Competencies you will acquire
              </h2>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {project.skills.map((skill) => (
                  <div
                    key={skill}
                    className="flex items-start gap-2.5 rounded-control border border-ink/10 bg-ivory-warm/50 px-3.5 py-3"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-forest/70" aria-hidden="true" />
                    <span className="text-[12.5px] leading-snug text-ink-soft">{skill}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="space-y-5">
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                Technologies
              </h2>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {project.technologies.map((tech) => (
                  <span
                    key={tech}
                    className="rounded-full border border-ink/12 bg-ivory-warm/60 px-2.5 py-1 font-mono text-[10.5px] text-ink-soft"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Prerequisites
              </h2>
              {project.prerequisites && project.prerequisites.length > 0 ? (
                <ul className="mt-4 space-y-2">
                  {project.prerequisites.map((prerequisite) => (
                    <li key={prerequisite} className="flex items-center gap-2 text-[12.5px] text-ink-soft">
                      <span aria-hidden="true" className="h-1 w-1 rounded-full bg-forest/70" />
                      {prerequisite}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[12.5px] leading-relaxed text-ink-faint">
                  No prerequisites — start at the beginning of the blueprint.
                </p>
              )}
            </Card>

            {project.tags.length > 0 ? (
              <Card className="p-6">
                <h2 className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                  Tagged topics
                </h2>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {project.tags.map((tag) => (
                    <Badge key={tag} tone="outline">
                      #{tag}
                    </Badge>
                  ))}
                </div>
              </Card>
            ) : null}
          </div>
        </div>

        <RelatedResources
          domain={project.domainSlug}
          q={primaryTechnology}
          title="Learning resources for this project"
          description="Official documentation and courses for the stack you are about to use."
          limit={4}
        />

        {primaryTechnology ? (
          <section aria-labelledby="reference-implementations" className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="max-w-2xl">
                <h2
                  id="reference-implementations"
                  className="flex items-center gap-2 font-serif text-[21px] tracking-[-0.015em] text-ink"
                >
                  <Code2 className="h-4 w-4 text-forest" aria-hidden="true" />
                  Reference implementations
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-muted">
                  Well-starred public repositories that use {primaryTechnology}. Read them for
                  structure and conventions — don&apos;t copy code you cannot explain.
                </p>
              </div>
              <Badge tone="outline">GitHub</Badge>
            </div>

            {referencesLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="h-40 animate-pulse rounded-card bg-ink/[0.06]" />
                ))}
              </div>
            ) : referencesError ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-card border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-[12.5px] text-[var(--color-danger)]">{referencesError}</p>
                <Button type="button" variant="secondary" size="sm" onClick={loadReferences}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </Button>
              </div>
            ) : references.length === 0 ? (
              <p className="rounded-card border border-dashed border-ink/15 bg-ivory-warm/45 px-4 py-6 text-center text-[12.5px] text-ink-faint">
                No public repositories matched {primaryTechnology} right now.
              </p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {references.map((repo) => (
                  <li key={repo.id}>
                    <Card interactive className="flex h-full flex-col p-5">
                      <div className="flex items-start justify-between gap-3">
                        <a
                          href={repo.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="break-words text-[13.5px] font-medium text-ink underline-offset-4 transition-colors hover:text-forest hover:underline"
                        >
                          {repo.fullName}
                          <ExternalLink
                            className="ml-1 inline h-3 w-3 align-baseline text-ink-faint"
                            aria-hidden="true"
                          />
                        </a>
                        <span className="shrink-0 font-mono text-[10.5px] text-ink-faint">
                          ★ {repo.stars.toLocaleString()}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-3 flex-1 text-[12.5px] leading-relaxed text-ink-muted">
                        {repo.description || 'No description was provided for this repository.'}
                      </p>

                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {repo.language ? (
                          <span className="rounded-full border border-ink/10 px-2 py-0.5 font-mono text-[10px] text-ink-faint">
                            {repo.language}
                          </span>
                        ) : null}
                        {repo.license && repo.license !== 'NOASSERTION' ? (
                          <span className="rounded-full border border-ink/10 px-2 py-0.5 font-mono text-[10px] text-ink-faint">
                            {repo.license}
                          </span>
                        ) : null}
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
