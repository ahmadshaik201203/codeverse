import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { apiFetch } from '@/lib/api';
import AnalyticsPage from '@/app/dashboard/analytics/page';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, apiFetch: vi.fn() };
});

const mockedApiFetch = vi.mocked(apiFetch);

describe('analytics page', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
  });

  it('renders metrics and skills returned for the signed-in user', async () => {
    mockedApiFetch.mockImplementation((endpoint: string) => {
      if (endpoint === '/analytics/summary') {
        return Promise.resolve({
          summary: {
            totalXp: 842,
            level: 4,
            currentStreakDays: 3,
            projectsCompleted: 2,
            totalAvailableProjects: 16,
            completionRate: 13,
            weeklyActivity: [{ day: 'Mon', commits: 2, tasks: 1 }],
            weeklyActivityAvailable: true,
          },
        }) as never;
      }
      return Promise.resolve({
        skills: [{ subject: 'Frontend', score: 75, fullMark: 100 }],
      }) as never;
    });

    render(<AnalyticsPage />);

    expect(await screen.findByText('842')).toBeTruthy();
    expect(screen.getByText('Frontend')).toBeTruthy();
    expect(screen.getByText('75 / 100')).toBeTruthy();
    expect(screen.getByText('Mon')).toBeTruthy();
    expect(mockedApiFetch).toHaveBeenCalledWith('/analytics/summary');
    expect(mockedApiFetch).toHaveBeenCalledWith('/analytics/radar');
  });

  it('keeps empty activity and skill states honest', async () => {
    mockedApiFetch.mockImplementation((endpoint: string) =>
      Promise.resolve(
        endpoint === '/analytics/summary'
          ? {
              summary: {
                totalXp: 0,
                level: 1,
                currentStreakDays: 0,
                projectsCompleted: 0,
                totalAvailableProjects: 0,
                completionRate: 0,
                weeklyActivity: [],
                weeklyActivityAvailable: false,
              },
            }
          : { skills: [] }
      ) as never
    );

    render(<AnalyticsPage />);

    expect(await screen.findByText('No verified skills yet')).toBeTruthy();
    expect(screen.getByText('No daily activity recorded yet')).toBeTruthy();
    expect(screen.getByText('0d')).toBeTruthy();
  });
});
