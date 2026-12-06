import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiFetch, ApiError } from '@/lib/api';
import { fetchDeveloperArticles } from '@/lib/integrations';
import CommunityPage from '@/app/dashboard/community/page';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, apiFetch: vi.fn() };
});

vi.mock('@/lib/integrations', () => ({
  fetchDeveloperArticles: vi.fn().mockResolvedValue({ data: [] }),
}));

const mockedApiFetch = vi.mocked(apiFetch);
const post = {
  _id: 'community-post-1',
  title: 'Choosing a React state library',
  content: 'What should I consider before choosing one for a small project?',
  tags: ['React'],
  authorName: 'Ada Student',
  authorCollege: 'Example College',
  upvotes: 2,
  replies: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('community discussions', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    vi.mocked(fetchDeveloperArticles).mockResolvedValue({ data: [] } as never);
  });

  it('surfaces failed upvotes and offers a working discussion retry', async () => {
    let listAttempts = 0;
    mockedApiFetch.mockImplementation((endpoint: string) => {
      if (endpoint.startsWith('/community/posts/') && endpoint.endsWith('/upvote')) {
        return Promise.reject(new ApiError('Sign in again before voting.', 401, 'UNAUTHORIZED')) as never;
      }
      if (endpoint.startsWith('/community/posts')) {
        listAttempts += 1;
        return Promise.resolve({ posts: listAttempts === 1 ? [post] : [] }) as never;
      }
      return Promise.resolve({}) as never;
    });

    render(<CommunityPage />);
    expect(await screen.findByText(post.title)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: `Upvote ${post.title}` }));
    expect(await screen.findByText('Sign in again before voting.')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Retry discussions' }));
    expect(await screen.findByText('No discussions yet')).toBeTruthy();
    expect(listAttempts).toBe(2);
  });
});
