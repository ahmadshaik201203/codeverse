'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Lock, Mail } from 'lucide-react';
import { ApiError, requestEmailOtp, verifyEmailOtp } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { AuthShell } from '@/components/auth/AuthShell';
import { JellyButton } from '@/components/ui/JellyButton';
import { Field, Input } from '@/components/ui/Field';
import { Spinner } from '@/components/ui/Spinner';

const retrySeconds = (error: unknown): number => {
  if (!(error instanceof ApiError)) return 0;
  const details = error.details as { retryAfterSeconds?: unknown } | undefined;
  return typeof details?.retryAfterSeconds === 'number' ? details.retryAfterSeconds : 0;
};

export default function VerifyEmailPage() {
  const router = useRouter();
  const { user, loading, logout, updateUser, refreshSession } = useAuth();
  const [code, setCode] = useState('');
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestedOnLoad = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
    } else if (user.emailVerified) {
      router.replace('/dashboard');
    }
  }, [loading, router, user]);

  const sendCode = useCallback(async () => {
    setError('');
    setNotice('');
    setSending(true);

    try {
      const response = await requestEmailOtp();
      setSecondsRemaining(Math.max(0, response.retryAfterSeconds));
      setNotice(response.message);
    } catch (requestError) {
      const cooldown = retrySeconds(requestError);
      if (cooldown > 0) setSecondsRemaining(cooldown);

      if (requestError instanceof ApiError && requestError.code === 'EMAIL_ALREADY_VERIFIED') {
        try {
          await refreshSession();
          router.replace('/dashboard');
          return;
        } catch (refreshError) {
          setError(
            refreshError instanceof Error
              ? refreshError.message
              : 'Your session could not be refreshed. Reload the page to continue.'
          );
        }
      } else {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Could not send a verification code. Try again.'
        );
      }
    } finally {
      setSending(false);
    }
  }, [refreshSession, router]);

  useEffect(() => {
    if (loading || !user || user.emailVerified || requestedOnLoad.current) return;
    requestedOnLoad.current = true;
    void sendCode();
  }, [loading, sendCode, user]);

  useEffect(() => {
    if (secondsRemaining <= 0) return;
    const timer = window.setTimeout(() => setSecondsRemaining((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsRemaining]);

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    if (!/^\d{6}$/.test(code)) {
      setError('Enter the six digit code from your email.');
      return;
    }
    if (!user) {
      setError('Sign in again before verifying your email.');
      return;
    }

    setVerifying(true);
    try {
      const response = await verifyEmailOtp(code);
      updateUser({ ...user, emailVerified: true });
      setNotice(response.message);
      await refreshSession();
      router.replace('/dashboard');
    } catch (verificationError) {
      setError(
        verificationError instanceof Error
          ? verificationError.message
          : 'Could not verify this code. Request a new one and try again.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <AuthShell
      title="Verify your email"
      description="Enter the code we sent to finish setting up your account."
      footer={
        <p className="text-sm text-ink-muted">
          Not the right account?{' '}
          <button
            type="button"
            onClick={handleLogout}
            className="font-medium text-forest underline-offset-4 transition-colors hover:text-forest-deep hover:underline"
          >
            Sign out
          </button>
        </p>
      }
    >
      {error ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-control border border-[var(--color-danger)]/30 bg-[var(--color-danger-tint)] px-3.5 py-3"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-danger)]"
            aria-hidden="true"
          />
          <p className="text-sm leading-relaxed text-[var(--color-danger)]">{error}</p>
        </div>
      ) : null}

      {notice ? (
        <p role="status" className="mb-6 text-sm leading-relaxed text-forest">
          {notice}
        </p>
      ) : null}

      <form onSubmit={handleVerify} method="post" className="space-y-5" noValidate>
        <Field label="Verification code" htmlFor="verification-code" hint="Enter all six digits">
          <Input
            id="verification-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            icon={Lock}
            placeholder="000000"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </Field>

        <JellyButton type="submit" fullWidth disabled={verifying || sending || !user}>
          {verifying ? (
            <>
              <Spinner label="Verifying email" />
              Verifying…
            </>
          ) : (
            <>
              Verify email
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </JellyButton>
      </form>

      <div className="mt-5 flex flex-col items-center gap-2 text-sm text-ink-muted">
        <span>{user?.email || 'Your account email'}</span>
        {secondsRemaining > 0 ? (
          <p role="timer">Request another code in {secondsRemaining} seconds.</p>
        ) : (
          <button
            type="button"
            onClick={() => void sendCode()}
            disabled={sending || verifying}
            className="inline-flex items-center gap-2 font-medium text-forest underline-offset-4 transition-colors hover:text-forest-deep hover:underline disabled:opacity-60"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            {sending ? 'Sending code…' : 'Resend code'}
          </button>
        )}
      </div>
    </AuthShell>
  );
}
