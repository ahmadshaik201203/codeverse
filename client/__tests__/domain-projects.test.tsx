import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DomainProjectsPage from '@/app/domains/[slug]/projects/page';
import { ApiError, apiFetch } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ slug: 'cybersecurity' }),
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

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return { ...actual, apiFetch: vi.fn() };
});

const mockedApiFetch = vi.mocked(apiFetch);

describe('DomainProjectsPage', () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
  });

  it('shows the API error instead of treating a failed response as an empty domain', async () => {
    mockedApiFetch.mockRejectedValue(new ApiError('Access denied.', 401, 'UNAUTHORIZED'));
    render(<DomainProjectsPage />);

    expect(await screen.findByText('Domain projects could not be loaded')).toBeTruthy();
    expect(screen.getByText('Access denied.')).toBeTruthy();
    expect(screen.queryByText('No projects yet for this domain')).toBeNull();

    mockedApiFetch.mockResolvedValue({ projects: [] });
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => expect(screen.getByText('No projects yet for this domain')).toBeTruthy());
    expect(mockedApiFetch).toHaveBeenLastCalledWith('/domains/cybersecurity/projects');
  });
});
