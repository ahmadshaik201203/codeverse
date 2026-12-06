import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import AdminPortalPage from '@/app/dashboard/admin/page';

vi.mock('@/components/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, apiFetch: vi.fn() };
});

const mockedApiFetch = vi.mocked(apiFetch);
const mockedUseAuth = vi.mocked(useAuth);

describe('admin portal access', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    mockedUseAuth.mockReturnValue({
      user: {
        _id: 'student-1',
        fullName: 'Ada Student',
        email: 'ada@example.test',
        college: '',
        department: '',
        year: '',
        preferredLanguage: 'English',
        onboarded: true,
        role: 'student',
      },
    } as never);
  });

  it('renders the server denial rather than admin data for a student', async () => {
    mockedApiFetch.mockImplementation((endpoint: string) =>
      endpoint === '/admin/overview'
        ? Promise.reject(new ApiError('Forbidden.', 403, 'FORBIDDEN')) as never
        : Promise.resolve({ projects: [{ title: 'Private admin project' }] }) as never
    );

    render(<AdminPortalPage />);

    expect(await screen.findByText('Administrator access required')).toBeTruthy();
    expect(screen.queryByText('Private admin project')).toBeNull();
    expect(mockedApiFetch).toHaveBeenCalledWith('/admin/overview');
  });
});
