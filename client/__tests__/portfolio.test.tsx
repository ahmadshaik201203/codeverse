import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { apiFetchRaw } from '@/lib/api';
import PublicPortfolioPage from '@/app/portfolio/[username]/page';

vi.mock('next/navigation', () => ({
  useParams: () => ({ username: 'ada-student' }),
}));

vi.mock('@/components/Navbar', () => ({ default: () => <nav /> }));
vi.mock('@/components/Footer', () => ({ default: () => <footer /> }));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, apiFetchRaw: vi.fn() };
});

const mockedApiFetchRaw = vi.mocked(apiFetchRaw);

describe('public portfolio page', () => {
  beforeEach(() => {
    mockedApiFetchRaw.mockReset();
  });

  it('renders the project description and estimated time returned by the API', async () => {
    mockedApiFetchRaw.mockResolvedValue(
      new Response(
        JSON.stringify({
        portfolio: {
          fullName: 'Ada Student',
          username: 'ada-student',
          college: 'Example College',
          department: 'Computer Science',
          year: '3rd Year',
          careerGoal: 'Frontend engineer',
          experienceLevel: 'Intermediate',
          bio: 'Building accessible products.',
          githubUrl: '',
          linkedinUrl: '',
          portfolioWebsite: '',
          xp: 240,
          level: 2,
          streak: 3,
          badges: [],
          skills: [{ name: 'React', score: 55 }],
          showcaseProjects: [
            {
              _id: 'project-1',
              title: 'Accessible project',
              description: 'A real project description from the catalogue.',
              difficulty: 'Intermediate',
              estimatedTime: '10 Hours',
              tags: ['accessibility'],
            },
          ],
        },
        }),
        { status: 200 }
      )
    );

    render(<PublicPortfolioPage />);

    expect(await screen.findByText('Ada Student')).toBeTruthy();
    expect(screen.getByText('A real project description from the catalogue.')).toBeTruthy();
    expect(screen.getByText('10 Hours')).toBeTruthy();
  });
});
