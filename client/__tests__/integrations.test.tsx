/**
 * Frontend tests for the external-API surfaces.
 *
 * The API client is mocked: these tests verify the loading, success, empty and
 * error states of the pages, not the third-party services. Real provider
 * behaviour is covered server-side in `server/src/__tests__/integrations.test.ts`.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiFetch, ApiError } from '@/lib/api';
import InterviewPage from '@/app/dashboard/interview/page';
import ReadinessPage from '@/app/dashboard/readiness/page';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, apiFetch: vi.fn() };
});

const mockedApiFetch = vi.mocked(apiFetch);

/**
 * The interview page also renders the contextual resource strip, which calls
 * `apiFetch` for recommendations. Route by endpoint so those calls cannot
 * consume the responses this suite is asserting on.
 */
const mockInterviewApi = (handler: () => Promise<unknown>): void => {
  mockedApiFetch.mockImplementation((endpoint: string) => {
    if (endpoint.startsWith('/resources/recommended')) {
      return Promise.resolve({ items: [] }) as never;
    }
    return handler() as never;
  });
};

const envelope = <T,>(items: T[]) => ({
  data: items,
  meta: {
    source: 'stub',
    cached: false,
    fetchedAt: '2026-11-24T00:00:00.000Z',
    count: items.length,
  },
});

const question = {
  id: 1,
  title: 'Explain the JavaScript event loop',
  url: 'https://stackoverflow.com/questions/1/event-loop',
  score: 42,
  answers: 5,
  answered: true,
  tags: ['javascript'],
  author: 'Walker',
  askedAt: '2026-01-01T00:00:00.000Z',
};

const job = {
  id: 'senior-frontend-engineer',
  title: 'Senior Frontend Engineer',
  company: 'Eventinc GmbH',
  location: 'Berlin',
  remote: true,
  tags: ['react'],
  url: 'https://www.arbeitnow.com/jobs/companies/eventinc/senior-frontend-engineer',
  postedAt: '',
  excerpt: 'Build accessible interfaces.',
};

describe('interview preparation page', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
  });

  it('requests the selected topic and renders questions with their source link', async () => {
    mockInterviewApi(() => Promise.resolve(envelope([question])));

    render(<InterviewPage />);

    expect(await screen.findByText(question.title)).toBeTruthy();
    expect(mockedApiFetch).toHaveBeenCalledWith(
      expect.stringContaining('/integrations/interview/questions?topic=javascript&limit=8')
    );

    const link = screen.getByRole('link', { name: /explain the javascript event loop/i });
    expect(link.getAttribute('href')).toBe(question.url);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(screen.getByText(/CC BY-SA/)).toBeTruthy();
  });

  it('switches topic and refetches when a practice chip is chosen', async () => {
    mockInterviewApi(() => Promise.resolve(envelope([question])));

    render(<InterviewPage />);
    await screen.findByText(question.title);

    await userEvent.click(screen.getByRole('button', { name: 'Python' }));

    expect(mockedApiFetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/integrations/interview/questions?topic=python')
    );
  });

  it('shows the server error and recovers on retry', async () => {
    let attempts = 0;
    mockInterviewApi(() => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(
            new ApiError(
              'The external service is rate limiting this server. Please try again in a few minutes.',
              429,
              'UPSTREAM_RATE_LIMITED'
            )
          )
        : Promise.resolve(envelope([question]));
    });

    render(<InterviewPage />);

    expect(await screen.findByText('Practice questions unavailable')).toBeTruthy();
    expect(screen.getByText(/rate limiting this server/i)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByText(question.title)).toBeTruthy();
    expect(screen.queryByText('Practice questions unavailable')).toBeNull();
  });

  it('shows an honest empty state instead of placeholder questions', async () => {
    mockInterviewApi(() => Promise.resolve(envelope([])));

    render(<InterviewPage />);

    expect(await screen.findByText('No questions for JavaScript')).toBeTruthy();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });
});

describe('career readiness page', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
  });

  it('renders live listings with company, remote flag and an outbound link', async () => {
    mockedApiFetch.mockResolvedValue(envelope([job]));

    render(<ReadinessPage />);

    expect(await screen.findByText('Senior Frontend Engineer')).toBeTruthy();
    expect(screen.getByText('Eventinc GmbH')).toBeTruthy();
    expect(screen.getByText('Remote')).toBeTruthy();
    expect(mockedApiFetch).toHaveBeenCalledWith(
      expect.stringContaining('/integrations/jobs?role=frontend&limit=9')
    );

    const link = screen.getByRole('link', { name: /view role on arbeitnow/i });
    expect(link.getAttribute('href')).toBe(job.url);
    expect(screen.getByText(/does not endorse, vet or guarantee/i)).toBeTruthy();
  });

  it('shows the unavailable state when the job board cannot be reached', async () => {
    mockedApiFetch.mockRejectedValue(
      new ApiError('The external service could not be reached right now.', 503, 'UPSTREAM_UNAVAILABLE')
    );

    render(<ReadinessPage />);

    expect(await screen.findByText('Job listings unavailable')).toBeTruthy();
    expect(screen.getByText(/could not be reached/i)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
