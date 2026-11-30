'use client';

import React, { useCallback, useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { RelatedResources } from '@/components/learn/RelatedResources';
import { ApiError } from '@/lib/api';
import {
  fetchInterviewQuestions,
  type IntegrationMeta,
  type InterviewQuestion,
} from '@/lib/integrations';
import { CheckCircle2, ExternalLink, MessageSquare, Mic2, RefreshCw, ThumbsUp } from 'lucide-react';

const TOPICS = [
  { tag: 'javascript', label: 'JavaScript' },
  { tag: 'typescript', label: 'TypeScript' },
  { tag: 'reactjs', label: 'React' },
  { tag: 'node.js', label: 'Node.js' },
  { tag: 'python', label: 'Python' },
  { tag: 'java', label: 'Java' },
  { tag: 'c++', label: 'C++' },
  { tag: 'sql', label: 'SQL' },
  { tag: 'system-design', label: 'System design' },
  { tag: 'data-structures', label: 'Data structures' },
];

export default function InterviewPrepPage() {
  const [topic, setTopic] = useState(TOPICS[0].tag);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [meta, setMeta] = useState<IntegrationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetchInterviewQuestions(topic, 8);
      setQuestions(response.data ?? []);
      setMeta(response.meta ?? null);
    } catch (err) {
      setQuestions([]);
      setMeta(null);
      setError(
        err instanceof ApiError ? err.message : 'Could not load practice questions right now.',
      );
    } finally {
      setLoading(false);
    }
  }, [topic]);

  useEffect(() => {
    load();
  }, [load]);

  const activeLabel = TOPICS.find((option) => option.tag === topic)?.label ?? topic;

  return (
    <DashboardLayout>
      <div className="space-y-7">
        <PageHeader
          eyebrow="Practice"
          title="Interview preparation"
          description="Real questions asked in technical interviews, drawn from the highest-voted Stack Overflow threads. Rehearse your answer with the AI mentor, then compare it with the community's."
          actions={
            <Button href="/dashboard/mentor" variant="secondary">
              <Mic2 className="h-4 w-4" aria-hidden="true" />
              Mock interview
            </Button>
          }
        />

        <div
          className="flex flex-wrap gap-1 border-b border-ink/10 pb-4"
          role="group"
          aria-label="Practice topic"
        >
          {TOPICS.map((option) => (
            <button
              key={option.tag}
              type="button"
              aria-pressed={topic === option.tag}
              onClick={() => setTopic(option.tag)}
              className={
                topic === option.tag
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
            Highest-voted threads tagged <span className="font-mono text-ink-soft">#{topic}</span>
            {meta ? ` · ${meta.count} questions` : ''}
          </p>
          <Badge tone="outline">Live from Stack Overflow</Badge>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-28 animate-pulse rounded-card bg-ink/[0.06]" />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            tone="error"
            icon={Mic2}
            title="Practice questions unavailable"
            description={error}
            action={
              <Button type="button" variant="secondary" size="sm" onClick={load}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </Button>
            }
          />
        ) : questions.length === 0 ? (
          <EmptyState
            icon={Mic2}
            title={`No questions for ${activeLabel}`}
            description="Stack Overflow returned no threads for this tag. Choose another topic to keep practising."
            action={
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setTopic(TOPICS[0].tag)}
              >
                Back to {TOPICS[0].label}
              </Button>
            }
          />
        ) : (
          <ul className="space-y-3">
            {questions.map((question) => (
              <li key={question.id}>
                <Card className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <a
                      href={question.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="font-serif text-[17px] leading-snug tracking-[-0.01em] text-ink underline-offset-4 transition-colors hover:text-forest hover:underline"
                    >
                      {question.title}
                      <ExternalLink
                        className="ml-1.5 inline h-3 w-3 align-baseline text-ink-faint"
                        aria-hidden="true"
                      />
                    </a>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-forest">
                      <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                      {question.score}
                    </span>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11.5px] text-ink-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
                      {question.answers} {question.answers === 1 ? 'answer' : 'answers'}
                    </span>
                    {question.answered ? (
                      <span className="inline-flex items-center gap-1.5 text-forest">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Accepted answer
                      </span>
                    ) : (
                      <span className="text-ink-faint">No accepted answer</span>
                    )}
                    {question.author ? <span>Asked by {question.author}</span> : null}
                  </div>

                  {question.tags.length > 0 ? (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {question.tags.map((tag) => (
                        <Badge key={tag} tone="outline">
                          #{tag}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}

        <RelatedResources
          category="interview-prep"
          title="Interview preparation resources"
          description="Structured plans and question banks that pair with this practice."
        />

        <p className="border-t border-ink/10 pt-4 text-[11.5px] leading-relaxed text-ink-faint">
          Questions are written by Stack Overflow contributors and published there under CC BY-SA
          4.0. Every title links to the original thread. CodeVerse shows the question and its
          metadata only — open the source to read the answers.
        </p>
      </div>
    </DashboardLayout>
  );
}
