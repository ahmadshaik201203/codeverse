import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import VerifyEmailPage from '@/app/verify-email/page';
import { requestEmailOtp, verifyEmailOtp } from '@/lib/api';

const { replace, authState, updateUser, refreshSession, logout } = vi.hoisted(() => ({
  replace: vi.fn(),
  authState: {
    user: {
      _id: 'firebase-uid',
      fullName: 'Ada Student',
      email: 'ada@codeverse.test',
      emailVerified: false,
      college: '',
      department: '',
      year: '',
      preferredLanguage: 'English',
      onboarded: false,
    },
    loading: false,
  },
  updateUser: vi.fn(),
  refreshSession: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    ...authState,
    updateUser,
    refreshSession,
    logout,
  }),
}));

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api')>('@/lib/api');
  return {
    ...actual,
    requestEmailOtp: vi.fn(),
    verifyEmailOtp: vi.fn(),
  };
});

const mockedRequestOtp = vi.mocked(requestEmailOtp);
const mockedVerifyOtp = vi.mocked(verifyEmailOtp);

describe('Verify email page', () => {
  beforeEach(() => {
    replace.mockReset();
    updateUser.mockReset();
    refreshSession.mockReset().mockResolvedValue(undefined);
    logout.mockReset();
    mockedRequestOtp.mockReset().mockResolvedValue({
      message: 'A verification code has been sent.',
      retryAfterSeconds: 30,
    });
    mockedVerifyOtp.mockReset().mockResolvedValue({
      message: 'Email verified.',
      user: { emailVerified: true },
      isNewUser: false,
    });
    authState.loading = false;
    authState.user.emailVerified = false;
  });

  it('requests a code on entry and starts the resend countdown', async () => {
    render(<VerifyEmailPage />);

    await waitFor(() => expect(mockedRequestOtp).toHaveBeenCalledTimes(1));
    expect((await screen.findByRole('timer')).textContent).toMatch(
      /request another code in 30 seconds/i
    );
    expect(screen.getByText('ada@codeverse.test')).toBeTruthy();
  });

  it('verifies the code and refreshes the Firebase session', async () => {
    render(<VerifyEmailPage />);
    await screen.findByRole('timer');

    const input = screen.getByLabelText(/verification code/i);
    fireEvent.change(input, { target: { value: '12a3456' } });
    expect((input as HTMLInputElement).value).toBe('123456');

    fireEvent.click(screen.getByRole('button', { name: /verify email/i }));

    await waitFor(() => expect(mockedVerifyOtp).toHaveBeenCalledWith('123456'));
    expect(updateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ada@codeverse.test', emailVerified: true })
    );
    expect(refreshSession).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'));
  });
});
