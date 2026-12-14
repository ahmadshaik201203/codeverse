import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import ProtectedRoute from '@/components/ProtectedRoute';

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
}));

const authState = vi.hoisted(() => ({
  user: null as null | {
    fullName: string;
    email: string;
    onboarded: boolean;
    emailVerified?: boolean;
  },
  loading: false,
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: authState.user,
    token: null,
    loading: authState.loading,
    authError: '',
    logout: vi.fn(),
    updateUser: vi.fn(),
  }),
}));

describe('ProtectedRoute', () => {
  beforeEach(() => {
    push.mockReset();
    replace.mockReset();
    authState.user = null;
    authState.loading = false;
  });

  it('redirects a signed-out visitor to the auth screen', async () => {
    render(
      <ProtectedRoute>
        <p>Dashboard content</p>
      </ProtectedRoute>
    );

    await waitFor(() => expect(push).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Dashboard content')).toBeNull();
  });

  it('shows a restoring state while Firebase resolves the session', () => {
    authState.loading = true;

    render(
      <ProtectedRoute>
        <p>Dashboard content</p>
      </ProtectedRoute>
    );

    expect(screen.getByText(/restoring your session/i)).toBeTruthy();
    expect(screen.queryByText('Dashboard content')).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it('renders the content for a signed-in user', () => {
    authState.user = {
      fullName: 'Student',
      email: 'student@codeverse.test',
      onboarded: true,
      emailVerified: true,
    };

    render(
      <ProtectedRoute>
        <p>Dashboard content</p>
      </ProtectedRoute>
    );

    expect(screen.getByText('Dashboard content')).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it('redirects an unverified account to email verification', async () => {
    authState.user = {
      fullName: 'Student',
      email: 'student@codeverse.test',
      onboarded: true,
      emailVerified: false,
    };

    render(
      <ProtectedRoute>
        <p>Dashboard content</p>
      </ProtectedRoute>
    );

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/verify-email'));
    expect(screen.queryByText('Dashboard content')).toBeNull();
  });
});
