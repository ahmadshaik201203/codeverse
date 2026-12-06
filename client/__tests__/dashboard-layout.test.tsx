import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DashboardLayout from '@/components/DashboardLayout';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push, replace: vi.fn() }),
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

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { fullName: 'Ada Student', role: 'student' },
    logout: vi.fn(),
  }),
}));

vi.mock('@/components/ProtectedRoute', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('DashboardLayout', () => {
  beforeEach(() => {
    push.mockReset();
  });

  it('submits the dashboard search to the project catalogue', async () => {
    const user = userEvent.setup();
    render(
      <DashboardLayout>
        <p>Dashboard content</p>
      </DashboardLayout>
    );

    await user.type(screen.getByRole('searchbox', { name: 'Search projects' }), 'React hooks');
    await user.keyboard('{Enter}');

    expect(push).toHaveBeenCalledWith('/dashboard/projects?search=React%20hooks');
  });

  it('links the activity shortcut to the dashboard activity feed', () => {
    render(
      <DashboardLayout>
        <p>Dashboard content</p>
      </DashboardLayout>
    );

    expect(screen.getByRole('link', { name: 'View recent activity' }).getAttribute('href')).toBe(
      '/dashboard#recent-activity'
    );
  });
});
