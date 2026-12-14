import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiFetch, apiFetchRaw, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import ProjectWorkspacePage from '@/app/projects/[projectId]/workspace/page';

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }));

vi.mock('next/navigation', () => ({
  useParams: () => ({ projectId: 'project-1' }),
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: vi.fn(),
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

vi.mock('@/components/workspace/SandboxedEditor', () => ({
  default: () => <div>Sandbox editor</div>,
}));

vi.mock('@/components/workspace/CodeReviewModal', () => ({
  default: () => null,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    apiFetch: vi.fn(),
    apiFetchRaw: vi.fn(),
  };
});

const mockedApiFetch = vi.mocked(apiFetch);
const mockedApiFetchRaw = vi.mocked(apiFetchRaw);
const mockedUseAuth = vi.mocked(useAuth);

const project = {
  _id: 'project-1',
  title: 'Workspace project',
  slug: 'workspace-project',
  category: 'Web',
  difficulty: 'Beginner' as const,
  description: 'A project used by the workspace UI test.',
  estimatedTime: '4 hours',
  skills: ['HTML'],
  technologies: ['HTML'],
  tags: ['Web'],
};

describe('project workspace', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    mockedApiFetchRaw.mockReset();
    mockPush.mockReset();
    mockedUseAuth.mockReturnValue({
      user: {
        _id: 'student-1',
        fullName: 'Test Student',
        email: 'student@example.test',
        emailVerified: true,
        college: '',
        department: '',
        year: '',
        preferredLanguage: 'English',
        onboarded: true,
        role: 'student',
      },
      token: 'test-token',
      loading: false,
      authError: '',
      logout: vi.fn(async () => {}),
      updateUser: vi.fn(),
      refreshSession: vi.fn(),
    });
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('waits for Firebase session restoration before loading workspace data', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      token: null,
      loading: true,
      authError: '',
      logout: vi.fn(async () => {}),
      updateUser: vi.fn(),
      refreshSession: vi.fn(),
    });

    render(<ProjectWorkspacePage />);

    expect(screen.getByText('Restoring your session')).toBeTruthy();
    expect(mockedApiFetch).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('redirects unauthenticated visitors without requesting workspace data', async () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      token: null,
      loading: false,
      authError: '',
      logout: vi.fn(async () => {}),
      updateUser: vi.fn(),
      refreshSession: vi.fn(),
    });

    render(<ProjectWorkspacePage />);

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/login'));
    expect(mockedApiFetch).not.toHaveBeenCalled();
    expect(screen.queryByText('Sandbox editor')).toBeNull();
  });

  it('distinguishes a project API failure from not found and retries', async () => {
    let attempts = 0;
    mockedApiFetch.mockImplementation(() => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new ApiError('Project service unavailable.', 503, 'SERVICE_UNAVAILABLE')) as never
        : Promise.resolve({ project }) as never;
    });

    render(<ProjectWorkspacePage />);

    expect(await screen.findByText('Workspace unavailable')).toBeTruthy();
    expect(screen.getByText('Project service unavailable.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Sandbox editor')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toContain('Workspace project');
    expect(attempts).toBe(2);
  });
});
