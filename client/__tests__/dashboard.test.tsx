import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import DashboardPage from '@/app/dashboard/page';
import { ApiError, apiFetch } from '@/lib/api';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      fullName: 'Ada Student',
      college: 'CodeVerse University',
      experienceLevel: 'Intermediate',
    },
  }),
}));

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, apiFetch: vi.fn() };
});

const mockedApiFetch = vi.mocked(apiFetch);

describe('DashboardPage', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
  });

  it('shows API failures instead of presenting failed recommendations or activity as empty data', async () => {
    mockedApiFetch.mockImplementation(async (endpoint) => {
      if (endpoint === '/gamification/stats') {
        return {
          stats: {
            xp: 0,
            level: 1,
            streak: 0,
            xpForNextLevel: 100,
            xpProgressInLevel: 0,
            badges: [],
            skills: [],
          },
        };
      }

      if (endpoint === '/projects?sort=recommended') {
        throw new ApiError('Project service unavailable.', 503, 'SERVICE_UNAVAILABLE');
      }

      throw new ApiError('Activity service unavailable.', 503, 'SERVICE_UNAVAILABLE');
    });

    render(<DashboardPage />);

    expect(await screen.findByText('Welcome back, Ada')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('Project service unavailable.')).toBeTruthy();
      expect(screen.getByText('Activity service unavailable.')).toBeTruthy();
    });
    expect(screen.queryByText('No projects available yet')).toBeNull();
    expect(screen.queryByText('No activity recorded yet')).toBeNull();
  });

  it('does not present failed account statistics as zero progress', async () => {
    mockedApiFetch.mockImplementation(async (endpoint) => {
      if (endpoint === '/gamification/stats') {
        throw new ApiError('Progress service unavailable.', 503, 'SERVICE_UNAVAILABLE');
      }
      if (endpoint === '/projects?sort=recommended') return { projects: [] };
      return { activity: [] };
    });

    render(<DashboardPage />);

    expect(await screen.findByText('Progress service unavailable.')).toBeTruthy();
    expect(screen.getByText('Level unavailable')).toBeTruthy();
    expect(screen.getByText('Progress unavailable until stats load.')).toBeTruthy();
    expect(screen.queryByText('0 XP')).toBeNull();
    expect(screen.queryByText('No verified skills yet')).toBeNull();
  });
});
