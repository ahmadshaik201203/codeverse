import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import SettingsPage from '@/app/dashboard/settings/page';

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
const updateUser = vi.fn();

const profile = {
  fullName: 'Ada Student',
  email: 'ada@example.test',
  college: 'Example College',
  department: 'Computer Science',
  year: '3rd Year',
  bio: 'Learner',
  githubUrl: 'https://github.com/ada',
  linkedinUrl: '',
  portfolioWebsite: '',
};

describe('settings page', () => {
  beforeEach(() => {
    localStorage.clear();
    mockedApiFetch.mockReset();
    mockedUseAuth.mockReturnValue({
      user: {
        _id: 'user-1',
        fullName: profile.fullName,
        email: profile.email,
        college: profile.college,
        department: profile.department,
        year: profile.year,
        preferredLanguage: 'English',
        onboarded: true,
      },
      updateUser,
    } as never);
  });

  it('loads and saves profile fields to the API, then updates the authenticated user', async () => {
    mockedApiFetch.mockImplementation((_endpoint: string, options?: RequestInit) => {
      if (options?.method === 'PATCH') {
        const requestBody = JSON.parse(String(options.body)) as Record<string, unknown>;
        return Promise.resolve({
          user: { ...profile, ...requestBody },
        }) as never;
      }
      return Promise.resolve({ user: profile }) as never;
    });

    render(<SettingsPage />);

    const college = await screen.findByLabelText('College or institution');
    expect((college as HTMLInputElement).value).toBe(profile.college);
    await userEvent.clear(college);
    await userEvent.type(college, 'Updated College');
    await userEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('Profile saved.')).toBeTruthy();
    expect(mockedApiFetch).toHaveBeenCalledWith('/auth/me', {
      method: 'PATCH',
      body: expect.stringContaining('"college":"Updated College"'),
    });
    expect(updateUser).toHaveBeenCalledWith(
      expect.objectContaining({ college: 'Updated College', fullName: profile.fullName })
    );
  });

  it('persists device preferences and broadcasts motion changes', async () => {
    mockedApiFetch.mockResolvedValue({ user: profile });
    const motionEvents: boolean[] = [];
    window.addEventListener('cv:reduce-motion', (event) => {
      motionEvents.push((event as CustomEvent<boolean>).detail);
    });

    render(<SettingsPage />);
    await screen.findByLabelText('College or institution');

    await userEvent.click(screen.getByRole('switch', { name: 'Reduce motion' }));
    expect(localStorage.getItem('cv:reduce-motion')).toBe('on');
    expect(document.documentElement.dataset.motion).toBe('reduced');
    expect(motionEvents).toContain(true);

    await userEvent.click(screen.getByRole('switch', { name: 'Smooth scrolling' }));
    expect(localStorage.getItem('cv:smooth-scroll')).toBe('off');
  });

  it('surfaces profile loading failures and retries the request', async () => {
    let attempts = 0;
    mockedApiFetch.mockImplementation(() => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new Error('Profile service unavailable.')) as never
        : Promise.resolve({ user: profile }) as never;
    });

    render(<SettingsPage />);

    expect(await screen.findByText('Could not load your profile right now.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Retry profile' }));
    await waitFor(() => {
      expect((screen.getByLabelText('College or institution') as HTMLInputElement).value).toBe(
        profile.college
      );
    });
    expect(attempts).toBe(2);
  });
});
