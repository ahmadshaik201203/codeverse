import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import RoadmapPage from '@/app/dashboard/roadmap/page';
import MyProjectsPage from '@/app/dashboard/my-projects/page';
import { ApiError } from '@/lib/api';
import { fetchMyProjects, fetchRoadmap, completeRoadmapTask } from '@/lib/progress';

const state = vi.hoisted(() => ({ selectedProject: '' }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({
    get: (name: string) => (name === 'project' ? state.selectedProject : null),
  }),
}));

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/learn/RelatedResources', () => ({
  RelatedResources: () => null,
}));

vi.mock('@/lib/progress', () => ({
  completeRoadmapTask: vi.fn(),
  fetchMyProjects: vi.fn(),
  fetchRoadmap: vi.fn(),
}));

const mockedFetchMyProjects = vi.mocked(fetchMyProjects);
const mockedFetchRoadmap = vi.mocked(fetchRoadmap);
const mockedCompleteRoadmapTask = vi.mocked(completeRoadmapTask);

describe('Roadmap and MyProjects pages', () => {
  beforeEach(() => {
    state.selectedProject = '';
    mockedFetchMyProjects.mockReset();
    mockedFetchRoadmap.mockReset();
    mockedCompleteRoadmapTask.mockReset();
  });

  it('does not present a failed project request as an empty roadmap list', async () => {
    mockedFetchMyProjects
      .mockRejectedValueOnce(new ApiError('Project list unavailable.', 503, 'SERVICE_UNAVAILABLE'))
      .mockResolvedValueOnce({ count: 0, enrollments: [] });

    render(<RoadmapPage />);

    expect(await screen.findByText('Project list unavailable.')).toBeTruthy();
    expect(screen.queryByText('No active roadmap yet')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    expect(await screen.findByText('No active roadmap yet')).toBeTruthy();
  });

  it('does not present a failed project request as an empty My Projects list', async () => {
    mockedFetchMyProjects.mockRejectedValue(
      new ApiError('Project list unavailable.', 503, 'SERVICE_UNAVAILABLE')
    );

    render(<MyProjectsPage />);

    expect(await screen.findByText('Project list unavailable.')).toBeTruthy();
    expect(screen.queryByText('You have not started a project yet')).toBeNull();
  });
});
