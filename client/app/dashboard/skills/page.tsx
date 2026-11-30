'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Bot, RefreshCw, ShieldCheck, Target } from 'lucide-react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { apiFetch, ApiError } from '@/lib/api';

interface Stats {
  xp: number;
  level: number;
  streak: number;
  badges: Array<{ id: string; name: string; description: string }>;
  skills: Array<{ name: string; score: number }>;
}

export default function SkillsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<{ stats: Stats }>('/gamification/stats');
      setStats(response.stats);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load your skill profile. Please try again.'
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
          eyebrow="AI tools"
          title="Skill profile"
          description="Scores come only from work the AI evaluator has reviewed and verified. They cannot be typed in."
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

        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="p-6 lg:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-serif text-[19px] tracking-[-0.01em] text-ink">
                <Activity className="h-4 w-4 text-forest" aria-hidden="true" />
                Verified scores
              </h2>
              <Badge tone="outline">Verified only</Badge>
            </div>

            <div className="mt-6">
              {loading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((row) => (
                    <div key={row} className="h-8 animate-pulse rounded bg-ink/[0.07]" />
                  ))}
                </div>
              ) : stats && stats.skills.length > 0 ? (
                <ul className="space-y-5">
                  {[...stats.skills]
                    .sort((a, b) => b.score - a.score)
                    .map((skill) => (
                      <li key={skill.name}>
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="truncate text-[13px] text-ink-soft">{skill.name}</span>
                          <span className="font-mono text-[11.5px] text-forest">{skill.score}%</span>
                        </div>
                        <div className="mt-2 h-[4px] overflow-hidden rounded-full bg-ink/10">
                          <div
                            className="h-full rounded-full bg-forest/75"
                            style={{ width: `${Math.max(0, Math.min(100, skill.score))}%` }}
                          />
                        </div>
                      </li>
                    ))}
                </ul>
              ) : (
                <EmptyState
                  icon={Activity}
                  title="No verified skills yet"
                  description="Submit a project task for AI verification. A passing verdict adds 5 points to that project's domain skill."
                  action={
                    <Button href="/dashboard/projects" variant="secondary" size="sm">
                      <Target className="h-3.5 w-3.5" aria-hidden="true" />
                      Open a project
                    </Button>
                  }
                  className="py-10"
                />
              )}
            </div>
          </Card>

          <div className="space-y-5">
            <Card className="p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-forest/25 bg-forest/[0.07] text-forest">
                <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <h3 className="mt-5 font-serif text-[18px] leading-snug text-ink">How scores move</h3>
              <ul className="mt-3 space-y-2 text-[12.5px] leading-relaxed text-ink-muted">
                <li>• Verified task submissions add 5 points to the domain skill.</li>
                <li>• Roadmap ticks track progress; they add no XP and never change scores.</li>
                <li>• Profile edits and direct API calls cannot set a score.</li>
              </ul>
              <Button href="/dashboard/mentor" variant="secondary" size="sm" fullWidth className="mt-5">
                <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                Ask the AI mentor
              </Button>
            </Card>

            <Card className="p-6">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                Earned badges
              </h3>
              {loading ? (
                <div className="mt-3 h-6 animate-pulse rounded bg-ink/[0.07]" />
              ) : stats && stats.badges.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {stats.badges.map((badge) => (
                    <li key={badge.id} className="text-[12.5px] text-ink-soft">
                      <span className="font-medium text-ink">{badge.name}</span>
                      {badge.description ? (
                        <span className="block text-[11.5px] text-ink-faint">{badge.description}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[12.5px] leading-relaxed text-ink-faint">
                  No badges yet. Completing every task in a project roadmap unlocks the Project
                  finisher badge.
                </p>
              )}
            </Card>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
