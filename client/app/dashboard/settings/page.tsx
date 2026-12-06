'use client';

import React, { useCallback, useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Switch';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Gauge, Waves } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';

/**
 * Settings — two honest groups:
 *  - Profile, stored on the account through PATCH /api/auth/me.
 *  - Device preferences, stored in localStorage and applied immediately.
 * Nothing here pretends to sync: the preferences are per browser, and the
 * email address belongs to the sign-in provider rather than this form.
 */
const MOTION_KEY = 'cv:reduce-motion';
const SCROLL_KEY = 'cv:smooth-scroll';

const YEAR_VALUES = ['', '1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'] as const;

interface ProfileState {
  fullName: string;
  college: string;
  department: string;
  year: string;
  bio: string;
  githubUrl: string;
  linkedinUrl: string;
  portfolioWebsite: string;
}

const EMPTY_PROFILE: ProfileState = {
  fullName: '',
  college: '',
  department: '',
  year: '',
  bio: '',
  githubUrl: '',
  linkedinUrl: '',
  portfolioWebsite: '',
};

const toText = (value: unknown): string => (typeof value === 'string' ? value : '');

const toProfile = (user: Record<string, unknown>): ProfileState => ({
  fullName: toText(user.fullName),
  college: toText(user.college),
  department: toText(user.department),
  year: toText(user.year),
  bio: toText(user.bio),
  githubUrl: toText(user.githubUrl),
  linkedinUrl: toText(user.linkedinUrl),
  portfolioWebsite: toText(user.portfolioWebsite),
});

function applyMotion(reduced: boolean) {
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  window.localStorage.setItem(MOTION_KEY, reduced ? 'on' : 'off');
  window.dispatchEvent(new CustomEvent<boolean>('cv:reduce-motion', { detail: reduced }));
}

function applySmoothScroll(enabled: boolean) {
  window.localStorage.setItem(SCROLL_KEY, enabled ? 'on' : 'off');
  window.dispatchEvent(new CustomEvent<boolean>('cv:smooth-scroll', { detail: enabled }));
}

function PreferenceRow({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
  statusOn,
  statusOff,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  statusOn: string;
  statusOff: string;
}) {
  return (
    <div className="flex items-center justify-between gap-5 py-5">
      <div className="flex min-w-0 items-start gap-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-forest/25 bg-forest/[0.07] text-forest">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-medium text-ink">{title}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">{description}</p>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-forest">
            {checked ? statusOn : statusOff}
          </p>
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={title} />
    </div>
  );
}

export default function SettingsPage() {
  const { user, updateUser } = useAuth();

  const [reduceMotion, setReduceMotion] = useState(false);
  const [smoothScroll, setSmoothScroll] = useState(true);

  const [profile, setProfile] = useState<ProfileState>(EMPTY_PROFILE);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileLoadFailed, setProfileLoadFailed] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    const motion = window.localStorage.getItem(MOTION_KEY) === 'on';
    const scroll = window.localStorage.getItem(SCROLL_KEY) !== 'off';
    setReduceMotion(motion);
    setSmoothScroll(scroll);
    applyMotion(motion);
    applySmoothScroll(scroll);
  }, []);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError('');
    try {
      const response = await apiFetch<{ user: Record<string, unknown> }>('/auth/me');
      setProfile(toProfile(response.user ?? {}));
      setProfileLoadFailed(false);
    } catch (error) {
      setProfileLoadFailed(true);
      setProfileError(
        error instanceof ApiError ? error.message : 'Could not load your profile right now.'
      );
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const onMotion = (next: boolean) => {
    setReduceMotion(next);
    applyMotion(next);
  };

  const onScroll = (next: boolean) => {
    setSmoothScroll(next);
    applySmoothScroll(next);
  };

  const updateField = (field: keyof ProfileState) => (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const value = event.target.value;
    setProfile((current) => ({ ...current, [field]: value }));
    setProfileSaved(false);
  };

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileError('');
    setProfileSaved(false);

    if (profile.fullName.trim().length < 2) {
      setProfileError('Enter your full name (at least 2 characters).');
      return;
    }

    setProfileSaving(true);

    try {
      const response = await apiFetch<{ user: Record<string, unknown> }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(profile),
      });

      const saved = toProfile(response.user ?? {});
      setProfile(saved);
      setProfileSaved(true);

      if (user) {
        updateUser({
          ...user,
          fullName: saved.fullName,
          college: saved.college,
          department: saved.department,
          year: saved.year,
        });
      }
    } catch (error) {
      setProfileError(
        error instanceof ApiError ? error.message : 'Could not save your profile. Please try again.'
      );
    } finally {
      setProfileSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-7">
        <PageHeader
          eyebrow="Settings"
          title="Profile and preferences"
          description="Your account details and the motion preferences for this device."
        />

        <Card className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-[1.15rem] tracking-[-0.015em] text-ink">
                Learner profile
              </h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-muted">
                Empty fields stay empty and appear as “Not provided” on your portfolio. Nothing is
                guessed on your behalf.
              </p>
            </div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-faint">
              {profileLoading ? 'Loading' : profileSaving ? 'Saving' : profileSaved ? 'Saved' : ' '}
            </p>
          </div>

          {profileError ? (
            <div
              role="alert"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-3.5 py-2.5"
            >
              <p className="text-[12.5px] text-[var(--color-danger)]">{profileError}</p>
              {profileLoadFailed ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadProfile()}
                >
                  Retry profile
                </Button>
              ) : null}
            </div>
          ) : null}

          <form className="mt-6 space-y-5" onSubmit={saveProfile} noValidate>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Full name" htmlFor="profile-name">
                <Input
                  id="profile-name"
                  name="fullName"
                  autoComplete="name"
                  value={profile.fullName}
                  onChange={updateField('fullName')}
                  disabled={profileLoading || profileSaving}
                  placeholder="Your name"
                />
              </Field>

              <Field label="Email" htmlFor="profile-email" hint="Managed by your sign-in provider.">
                <Input
                  id="profile-email"
                  name="email"
                  value={user?.email ?? ''}
                  readOnly
                  disabled
                  placeholder="Not provided"
                />
              </Field>

              <Field label="College or institution" htmlFor="profile-college">
                <Input
                  id="profile-college"
                  name="college"
                  value={profile.college}
                  onChange={updateField('college')}
                  disabled={profileLoading || profileSaving}
                  placeholder="Not provided"
                />
              </Field>

              <Field label="Department" htmlFor="profile-department">
                <Input
                  id="profile-department"
                  name="department"
                  value={profile.department}
                  onChange={updateField('department')}
                  disabled={profileLoading || profileSaving}
                  placeholder="Not provided"
                />
              </Field>

              <Field label="Year of study" htmlFor="profile-year">
                <select
                  id="profile-year"
                  name="year"
                  className="control h-11 w-full"
                  value={profile.year}
                  onChange={updateField('year')}
                  disabled={profileLoading || profileSaving}
                >
                  <option value="">Not provided</option>
                  {YEAR_VALUES.filter(Boolean).map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Bio" htmlFor="profile-bio" optional>
              <Textarea
                id="profile-bio"
                name="bio"
                value={profile.bio}
                onChange={updateField('bio')}
                disabled={profileLoading || profileSaving}
                placeholder="Not provided"
                maxLength={600}
              />
            </Field>

            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="GitHub" htmlFor="profile-github" optional>
                <Input
                  id="profile-github"
                  name="githubUrl"
                  inputMode="url"
                  value={profile.githubUrl}
                  onChange={updateField('githubUrl')}
                  disabled={profileLoading || profileSaving}
                  placeholder="https://github.com/you"
                />
              </Field>

              <Field label="LinkedIn" htmlFor="profile-linkedin" optional>
                <Input
                  id="profile-linkedin"
                  name="linkedinUrl"
                  inputMode="url"
                  value={profile.linkedinUrl}
                  onChange={updateField('linkedinUrl')}
                  disabled={profileLoading || profileSaving}
                  placeholder="https://linkedin.com/in/you"
                />
              </Field>

              <Field label="Portfolio site" htmlFor="profile-website" optional>
                <Input
                  id="profile-website"
                  name="portfolioWebsite"
                  inputMode="url"
                  value={profile.portfolioWebsite}
                  onChange={updateField('portfolioWebsite')}
                  disabled={profileLoading || profileSaving}
                  placeholder="https://you.dev"
                />
              </Field>
            </div>

            <p className="text-[11.5px] leading-relaxed text-ink-faint">
              Links must start with http:// or https://. Your password is managed by Firebase; this
              page never receives it.
            </p>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={profileLoading || profileSaving}>
                {profileSaving ? 'Saving…' : 'Save profile'}
              </Button>
              {profileSaved ? (
                <span role="status" className="text-[12.5px] text-forest">
                  Profile saved.
                </span>
              ) : null}
            </div>
          </form>
        </Card>

        <Card className="divide-y divide-ink/10 px-6 py-1">
          <PreferenceRow
            icon={Gauge}
            title="Reduce motion"
            description="Calms animations and transitions across the site, same as your operating system's reduced-motion setting."
            checked={reduceMotion}
            onChange={onMotion}
            statusOn="Motion reduced"
            statusOff="Motion full"
          />
          <PreferenceRow
            icon={Waves}
            title="Smooth scrolling"
            description="Glides page scrolling with momentum instead of jumping directly to the new position."
            checked={smoothScroll}
            onChange={onScroll}
            statusOn="Smooth scrolling on"
            statusOff="Smooth scrolling off"
          />
        </Card>
      </div>
    </DashboardLayout>
  );
}
