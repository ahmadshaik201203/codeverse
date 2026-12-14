import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { apiFetch, createFirebaseSession } from '@/lib/api';
import { AuthProvider, useAuth } from '@/context/AuthContext';

vi.mock('@/lib/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: null, authStateReady: async () => undefined }),
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(),
  signOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    apiFetch: vi.fn(),
    setAuthTokenProvider: vi.fn(),
    createFirebaseSession: vi.fn(),
  };
});

const mockedOnAuthStateChanged = vi.mocked(onAuthStateChanged);
const mockedSignOut = vi.mocked(signOut);
const mockedApiFetch = vi.mocked(apiFetch);
const mockedSession = vi.mocked(createFirebaseSession);

let emitAuthState: ((user: FirebaseUser | null) => void) | null = null;

// Built per test: the config restores mocks between tests, which clears a
// module-level mock's implementation.
const createFirebaseUser = (): FirebaseUser =>
  ({
    uid: 'uid-1',
    email: 'student@codeverse.test',
    displayName: null,
    getIdToken: vi.fn().mockResolvedValue('firebase-id-token'),
  }) as unknown as FirebaseUser;

function Probe() {
  const { user, token, loading, authError, logout } = useAuth();

  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="token">{token ?? 'none'}</span>
      <span data-testid="email">{user?.email ?? 'none'}</span>
      <span data-testid="verified">{user ? String(user.emailVerified) : 'none'}</span>
      <span data-testid="name">{user?.fullName ?? 'none'}</span>
      <span data-testid="role">{user?.role ?? 'none'}</span>
      <span data-testid="college">{user?.college ?? 'none'}</span>
      <span data-testid="experience">{user?.experienceLevel ?? 'none'}</span>
      <span data-testid="error">{authError || 'none'}</span>
      <button type="button" onClick={logout}>
        Sign out
      </button>
    </div>
  );
}

const renderProvider = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );

describe('AuthProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    mockedOnAuthStateChanged.mockReset();
    mockedSignOut.mockClear();
    mockedApiFetch.mockReset();
    mockedSession.mockReset();
    emitAuthState = null;

    mockedOnAuthStateChanged.mockImplementation((_auth, callback) => {
      emitAuthState = callback as (user: FirebaseUser | null) => void;
      return () => undefined;
    });
  });

  it('starts on the auth screen when nobody is signed in', async () => {
    renderProvider();

    await act(async () => {
      emitAuthState?.(null);
    });

    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('false'));
    expect(screen.getByTestId('email').textContent).toBe('none');
    expect(screen.getByTestId('token').textContent).toBe('none');
  });

  it('adopts the session only after the account is provisioned', async () => {
    mockedSession.mockResolvedValue({
      user: {
        role: 'student',
        fullName: 'Ada Student',
        college: 'CodeVerse University',
        experienceLevel: 'Intermediate',
        onboarded: true,
      },
      isNewUser: true,
    });

    renderProvider();

    await act(async () => {
      emitAuthState?.(createFirebaseUser());
    });

    await waitFor(() =>
      expect(screen.getByTestId('email').textContent).toBe('student@codeverse.test')
    );
    expect(mockedSession).toHaveBeenCalledWith('firebase-id-token');
    expect(screen.getByTestId('role').textContent).toBe('student');
    expect(screen.getByTestId('name').textContent).toBe('Ada Student');
    expect(screen.getByTestId('college').textContent).toBe('CodeVerse University');
    expect(screen.getByTestId('experience').textContent).toBe('Intermediate');
    expect(screen.getByTestId('token').textContent).toBe('firebase-id-token');
    expect(screen.getByTestId('loading').textContent).toBe('false');
    expect(screen.getByTestId('error').textContent).toBe('none');
  });

  it('does not expose a signed-in state when provisioning fails', async () => {
    const { ApiError } = await import('@/lib/api');
    mockedSession.mockRejectedValue(
      new ApiError('A CodeVerse account already exists for this email.', 409, 'ACCOUNT_EMAIL_CONFLICT')
    );

    renderProvider();

    await act(async () => {
      emitAuthState?.(createFirebaseUser());
    });

    await waitFor(() =>
      expect(screen.getByTestId('error').textContent).toMatch(/already exists for this email/i)
    );
    expect(screen.getByTestId('email').textContent).toBe('none');
    expect(screen.getByTestId('token').textContent).toBe('none');
    // The half-session is closed so Firebase and the app agree.
    expect(mockedSignOut).toHaveBeenCalled();
  });

  it('records the provisioning result so later loads skip /auth/session', async () => {
    mockedSession.mockResolvedValue({ user: { role: 'faculty' }, isNewUser: false });

    renderProvider();

    await act(async () => {
      emitAuthState?.(createFirebaseUser());
    });

    await waitFor(() =>
      expect(screen.getByTestId('email').textContent).toBe('student@codeverse.test')
    );
    expect(mockedSession).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem('cv:session:uid-1') ?? '{}')).toEqual({
      role: 'faculty',
      emailVerified: true,
    });
  });

  it('does not re-provision on a later load of the same account', async () => {
    // A previous load already provisioned this browser.
    localStorage.setItem('cv:session:uid-1', JSON.stringify({ role: 'student' }));
    mockedApiFetch.mockResolvedValue({
      user: {
        role: 'student',
        fullName: 'Ada Student',
        college: 'CodeVerse University',
        experienceLevel: 'Intermediate',
        onboarded: true,
      },
    });

    renderProvider();

    await act(async () => {
      emitAuthState?.(createFirebaseUser());
    });

    await waitFor(() =>
      expect(screen.getByTestId('email').textContent).toBe('student@codeverse.test')
    );
    expect(screen.getByTestId('role').textContent).toBe('student');
    expect(screen.getByTestId('name').textContent).toBe('Ada Student');
    expect(screen.getByTestId('college').textContent).toBe('CodeVerse University');
    expect(screen.getByTestId('experience').textContent).toBe('Intermediate');
    expect(screen.getByTestId('token').textContent).toBe('firebase-id-token');
    expect(mockedApiFetch).toHaveBeenCalledWith('/auth/me');
    // The rate-limited endpoint is not touched again by ordinary navigation.
    expect(mockedSession).not.toHaveBeenCalled();
  });

  it('keeps the Firebase session when /auth/session is rate limited', async () => {
    const { ApiError } = await import('@/lib/api');
    mockedSession.mockRejectedValue(
      new ApiError('Too many sign-in attempts. Please wait and try again.', 429, 'RATE_LIMITED')
    );

    renderProvider();

    await act(async () => {
      emitAuthState?.(createFirebaseUser());
    });

    await waitFor(() => expect(screen.getByTestId('error').textContent).toMatch(/too many/i));
    expect(screen.getByTestId('email').textContent).toBe('none');
    // A 429 says nothing about the identity: do not destroy the session.
    expect(mockedSignOut).not.toHaveBeenCalled();
  });

  it('keeps an unverified Firebase account signed in only for the verification flow', async () => {
    mockedSession.mockResolvedValue({
      user: { role: 'student', emailVerified: false },
      isNewUser: true,
    });

    renderProvider();

    await act(async () => {
      emitAuthState?.(createFirebaseUser());
    });

    await waitFor(() => expect(screen.getByTestId('verified').textContent).toBe('false'));
    expect(screen.getByTestId('email').textContent).toBe('student@codeverse.test');
    expect(screen.getByTestId('token').textContent).toBe('firebase-id-token');
    expect(JSON.parse(localStorage.getItem('cv:session:uid-1') ?? '{}')).toMatchObject({
      emailVerified: false,
    });
  });

  it('signs out of Firebase and clears the session', async () => {
    mockedSession.mockResolvedValue({ user: { role: 'student' }, isNewUser: false });
    localStorage.setItem('token', 'legacy-token');

    renderProvider();

    await act(async () => {
      emitAuthState?.(createFirebaseUser());
    });
    await waitFor(() =>
      expect(screen.getByTestId('email').textContent).toBe('student@codeverse.test')
    );

    await userEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => expect(screen.getByTestId('email').textContent).toBe('none'));
    expect(mockedSignOut).toHaveBeenCalled();
    expect(screen.getByTestId('token').textContent).toBe('none');
    expect(localStorage.getItem('token')).toBeNull();
  });
});
