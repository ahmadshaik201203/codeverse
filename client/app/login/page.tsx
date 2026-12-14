'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import { AuthShell } from '@/components/auth/AuthShell';
import { SignInCard } from '@/components/auth/SignInCard';

const INVALID_CREDENTIALS = 'Email or password is incorrect';

/** Firebase deliberately hides which half of the credential was wrong. */
const describeSignInError = (code: string | undefined): string => {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-email':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return INVALID_CREDENTIALS;
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Cannot reach Firebase. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Email and password sign-in is not enabled for this project.';
    default:
      return 'Could not sign you in. Please try again.';
  }
};

/**
 * Google sign-in failures. A user who closes the popup made a choice, not an
 * error, so those codes map to an empty string and render nothing.
 */
const describeGoogleError = (code: string | undefined): string => {
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google popup. Allow pop-ups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'Google sign-in is not authorised for this domain. Add it under Firebase Authentication → Settings → Authorized domains.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled for this Firebase project.';
    case 'auth/network-request-failed':
      return 'Cannot reach Firebase. Check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    default:
      return 'Could not sign in with Google. Please try again.';
  }
};

/**
 * Password-reset errors. "No account" is deliberately not distinguished from
 * success: the page must not become an account-existence oracle.
 */
const describeResetError = (code: string | undefined): string => {
  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address, then choose “Forgot password?” again.';
    case 'auth/too-many-requests':
      return 'Too many reset requests. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Cannot reach Firebase. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Password reset by email is not enabled for this project.';
    default:
      return '';
  }
};

export default function LoginPage() {
  const router = useRouter();
  const { user, authError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetNotice, setResetNotice] = useState('');

  // Already signed in (or the session was restored): go to the dashboard.
  useEffect(() => {
    if (user) router.replace(user.emailVerified ? '/dashboard' : '/verify-email');
  }, [user, router]);

  // Keep the form busy until provisioning has either succeeded (user set, which
  // redirects) or failed (authError). This prevents a brief "signed in" flash.
  useEffect(() => {
    if (loading && (user || authError)) setLoading(false);
  }, [loading, user, authError]);

  const handleGoogleSignIn = async () => {
    setError('');
    setGoogleLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      // Let the user pick which Google account to use instead of silently
      // reusing the last one.
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(getFirebaseAuth(), provider);
      // Navigation happens once the provider has provisioned the account.
    } catch (err: unknown) {
      const message = describeGoogleError((err as { code?: string }).code);
      setError(message);
      setGoogleLoading(false);
    }
  };

  /**
   * Sends Firebase's own reset email. It works for email/password accounts;
   * Google-only accounts have no CodeVerse password to reset, so the notice
   * says which method applies instead of pretending a reset happened.
   */
  const handleForgotPassword = async () => {
    setError('');
    setResetNotice('');

    const address = email.trim();
    if (!address) {
      setError('Enter the email address you signed up with, then choose “Forgot password?”.');
      return;
    }

    setResetLoading(true);

    try {
      await sendPasswordResetEmail(getFirebaseAuth(), address);
      setResetNotice(
        `If an email/password account exists for ${address}, a reset link is on its way. Google sign-ins do not have a CodeVerse password to reset.`
      );
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      const message = describeResetError(code);
      setError(message || 'Could not send the reset email. Please try again.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Enter both your email and password to continue.');
      return;
    }

    setLoading(true);

    try {
      await signInWithEmailAndPassword(getFirebaseAuth(), email.trim(), password);
      // Stay in the loading state: the auth provider provisions the CodeVerse
      // account and then either redirects or reports an error.
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      setError(describeSignInError(code));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      bare
      title="Sign in"
      description="Sign in to continue your engineering roadmap."
      footer={
        <p className="text-[13px] text-ink-muted">
          New to CodeVerse?{' '}
          <Link
            href="/register"
            className="font-medium text-forest underline-offset-4 transition-colors hover:text-forest-deep hover:underline"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <SignInCard
        email={email}
        password={password}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onSubmit={handleSubmit}
        onGoogleSignIn={handleGoogleSignIn}
        onForgotPassword={handleForgotPassword}
        loading={loading}
        googleLoading={googleLoading}
        resetLoading={resetLoading}
        error={error || authError}
        notice={resetNotice}
      />
    </AuthShell>
  );
}
