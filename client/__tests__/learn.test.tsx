import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSearchParams } from 'next/navigation';
import { apiFetch, ApiError } from '@/lib/api';
import LearnPage from '@/app/dashboard/learn/page';
import type { ResourceSummary } from '@/lib/resources';

vi.mock('next/navigation', () => ({
  useSearchParams: vi.fn(),
}));

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, apiFetch: vi.fn() };
});

const mockedApiFetch = vi.mocked(apiFetch);
const mockedSearchParams = vi.mocked(useSearchParams);

const category = {
  slug: 'languages' as const,
  name: 'Programming languages',
  description: 'Language resources',
  icon: 'code',
  count: 1,
};

const resource: ResourceSummary = {
  slug: 'python-tutorial',
  title: 'Python tutorial',
  description: 'Learn Python fundamentals.',
  category: 'languages',
  subcategory: 'Python',
  provider: 'Example Academy',
  url: 'https://example.com/python',
  difficulty: 'beginner',
  pricing: 'free',
  format: 'tutorial',
  tags: ['python'],
  bookmarked: false,
  progress: null,
};

describe('Explore & Learn page', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    mockedSearchParams.mockReturnValue(new URLSearchParams('category=languages') as never);
  });

  it('applies a category passed by recommendation links and supports save and remove', async () => {
    mockedApiFetch.mockImplementation((endpoint: string) => {
      if (endpoint === '/resources/categories') {
        return Promise.resolve({ categories: [category] }) as never;
      }
      if (endpoint.startsWith('/resources?')) {
        return Promise.resolve({
          items: [resource],
          total: 1,
          page: 1,
          limit: 12,
          pages: 1,
        }) as never;
      }
      return Promise.resolve({ bookmarked: true }) as never;
    });

    render(<LearnPage />);

    expect(
      (await screen.findByRole('button', { name: /programming languages/i })).getAttribute(
        'aria-pressed'
      )
    ).toBe('true');
    await waitFor(() => {
      expect(mockedApiFetch).toHaveBeenCalledWith(
        expect.stringMatching(/^\/resources\?.*category=languages/)
      );
    });

    const saveButton = await screen.findByRole('button', { name: 'Save Python tutorial' });
    await userEvent.click(saveButton);
    expect(mockedApiFetch).toHaveBeenCalledWith('/resources/python-tutorial/bookmark', {
      method: 'POST',
    });
    expect(
      (
        await screen.findByRole('button', {
          name: 'Remove Python tutorial from saved',
        })
      ).getAttribute('aria-pressed')
    ).toBe('true');

    await userEvent.click(screen.getByRole('button', { name: 'Remove Python tutorial from saved' }));
    expect(mockedApiFetch).toHaveBeenCalledWith('/resources/python-tutorial/bookmark', {
      method: 'DELETE',
    });
    expect(
      (await screen.findByRole('button', { name: 'Save Python tutorial' })).getAttribute(
        'aria-pressed'
      )
    ).toBe('false');
  });

  it('reports category load failures and retries them', async () => {
    let categoryAttempts = 0;
    mockedApiFetch.mockImplementation((endpoint: string) => {
      if (endpoint === '/resources/categories') {
        categoryAttempts += 1;
        return categoryAttempts === 1
          ? Promise.reject(new ApiError('Categories are unavailable.', 503, 'UNAVAILABLE')) as never
          : Promise.resolve({ categories: [category] }) as never;
      }
      return Promise.resolve({
        items: [],
        total: 0,
        page: 1,
        limit: 12,
        pages: 1,
      }) as never;
    });

    render(<LearnPage />);

    expect(await screen.findByText('Categories are unavailable.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Retry categories' }));
    expect(await screen.findByRole('button', { name: /programming languages/i })).toBeTruthy();
  });
});
