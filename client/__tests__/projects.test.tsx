import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProjectsDiscoveryPage from '@/app/dashboard/projects/page';
import ProjectDetailPage from '@/app/projects/[projectId]/page';
import { ApiError, apiFetch } from '@/lib/api';
import { fetchGithubReferences } from '@/lib/integrations';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useParams: () => ({ projectId: 'rag-document-chat' }),
  useRouter: () => ({ push }),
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

vi.mock('@/components/ProjectCard', () => ({
  default: ({ project }: { project: { title: string } }) => <article>{project.title}</article>,
}));

vi.mock('@/components/learn/RelatedResources', () => ({
  RelatedResources: () => null,
}));

vi.mock('@/lib/integrations', () => ({
  fetchGithubReferences: vi.fn().mockResolvedValue({ data: [] }),
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, apiFetch: vi.fn() };
});

const mockedApiFetch = vi.mocked(apiFetch);
const mockedGithubReferences = vi.mocked(fetchGithubReferences);

const project = {
  _id: 'project-1',
  slug: 'rag-document-chat',
  title: 'RAG Knowledge Assistant',
  domainSlug: 'generative-ai',
  category: 'AI',
  difficulty: 'Advanced' as const,
  description: 'Build a grounded document assistant.',
  problemStatement: 'Build retrieval augmented generation.',
  estimatedTime: '18 hours',
  skills: ['Embeddings'],
  technologies: ['Python'],
  tags: ['AI'],
};

describe('Project discovery and detail', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    mockedGithubReferences.mockReset().mockResolvedValue({
      data: [],
      meta: { source: 'github', cached: false, fetchedAt: '', count: 0 },
    });
    push.mockReset();
  });

  it('uses the dashboard search query and retries a failed catalogue request', async () => {
    window.history.replaceState({}, '', '/dashboard/projects?search=RAG');
    mockedApiFetch
      .mockRejectedValueOnce(new ApiError('Project service unavailable.', 503, 'SERVICE_UNAVAILABLE'))
      .mockResolvedValueOnce({ projects: [project] });

    render(<ProjectsDiscoveryPage />);

    expect(await screen.findByText('Project service unavailable.')).toBeTruthy();
    expect(mockedApiFetch).toHaveBeenCalledWith('/projects?search=RAG&sort=recommended');

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('RAG Knowledge Assistant')).toBeTruthy();
    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
  });

  it('distinguishes an unavailable project from a 404 and retries the request', async () => {
    mockedApiFetch
      .mockRejectedValueOnce(new ApiError('Project service unavailable.', 503, 'SERVICE_UNAVAILABLE'))
      .mockResolvedValueOnce({ project });

    render(<ProjectDetailPage />);

    expect(await screen.findByText('Project unavailable')).toBeTruthy();
    expect(screen.getByText('Project service unavailable.')).toBeTruthy();
    expect(screen.queryByText('Project not found')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: project.title })).toBeTruthy());
    expect(mockedApiFetch).toHaveBeenCalledTimes(2);
  });
});
