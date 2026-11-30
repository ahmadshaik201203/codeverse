'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import { ApiError, createFirebaseSession, setAuthTokenProvider } from '@/lib/api';

export type UserRole = 'student' | 'faculty' | 'admin';

export interface User {
  _id: string;
  fullName: string;
  email: string;
  college: string;
  department: string;
  year: string;
  preferredLanguage: string;
  onboarded: boolean;
  role?: UserRole;
  avatarUrl?: string;
  careerGoal?: string;
  experienceLevel?: string;
  knownTechnologies?: string[];
  learningLanguage?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  /** Set when Firebase succeeded but the CodeVerse account could not be established. */
  authError: string;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const toRole = (value: unknown): UserRole | undefined =>
  value === 'student' || value === 'faculty' || value === 'admin' ? value : undefined;

/**
 * Builds the view model the existing screens expect from the Firebase account.
 * Profile fields stay empty until the learner completes onboarding; nothing is
 * invented here.
 */
const toAppUser = (firebaseUser: FirebaseUser, role?: UserRole): User => ({
  _id: firebaseUser.uid,
  fullName:
    firebaseUser.displayName?.trim() || firebaseUser.email?.split('@')[0] || 'Engineer',
  email: firebaseUser.email ?? '',
  college: '',
  department: '',
  year: '',
  preferredLanguage: 'English',
  // The dashboard is the landing screen for every authenticated account; the
  // onboarding flow remains reachable and is not forced by this view model.
  onboarded: true,
  ...(role ? { role } : {}),
});

/**
 * Turns a provisioning failure into something a person can act on. These are the
 * cases the server reports deliberately; anything else falls back to the
 * server's own message.
 */
const describeProvisioningError = (error: unknown): string => {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'EMAIL_NOT_VERIFIED':
        return 'This email already belongs to a CodeVerse account. Verify your email with your sign-in provider, then try again.';
      case 'ACCOUNT_EMAIL_CONFLICT':
        return 'An account already exists for this email with a different sign-in method. Sign in the original way, or ask an administrator to resolve it.';
      case 'AUTH_PROVIDER_NOT_CONFIGURED':
      case 'AUTH_PROVIDER_UNAVAILABLE':
        return 'Account setup is temporarily unavailable. Please try again shortly.';
      case 'NETWORK_ERROR':
        return 'Cannot reach the CodeVerse API. Check that the server is running and try again.';
      default:
        return error.message || 'Could not set up your CodeVerse account. Please try again.';
    }
  }

  return 'Could not set up your CodeVerse account. Please try again.';
};

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string>('');

  // Registered during render, not only in an effect: child effects run before
  // the provider's own effect, so a dashboard page that loads data on mount
  // would otherwise fire its first requests without a token.
  const provideToken = async () => {
    const auth = getFirebaseAuth();
    // On a fresh load Firebase restores the persisted session asynchronously;
    // wait for it so the first API calls carry a token instead of returning 401.
    try {
      await auth.authStateReady();
    } catch {
      // Fall through: a failed restore simply means no token.
    }
    const current = auth.currentUser;
    return current ? current.getIdToken() : null;
  };
  setAuthTokenProvider(provideToken);

  useEffect(() => {
    let cancelled = false;

    // Re-register on mount: development StrictMode runs an extra
    // mount/unmount cycle, and the provider must survive it.
    setAuthTokenProvider(provideToken);

    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), async (firebaseUser) => {
      if (cancelled) return;

      if (!firebaseUser) {
        // Drop any session left behind by the previous password flow. A
        // provisioning error set just before this sign-out is intentionally
        // preserved so the user can read it.
        localStorage.removeItem('token');
        setUser(null);
        setToken(null);
        setLoading(false);
        return;
      }

      try {
        const idToken = await firebaseUser.getIdToken();

        // The API provisions (or links) the MongoDB account idempotently. A
        // failure here must not look like a successful login.
        const session = await createFirebaseSession(idToken);
        if (cancelled) return;

        setUser(
          toAppUser(firebaseUser, toRole((session.user as { role?: unknown } | undefined)?.role))
        );
        setToken(idToken);
        setAuthError('');
        setLoading(false);
      } catch (error) {
        if (cancelled) return;

        setUser(null);
        setToken(null);
        localStorage.removeItem('token');
        setAuthError(describeProvisioningError(error));
        setLoading(false);

        // Keep Firebase and the application in agreement: no half-session.
        try {
          await signOut(getFirebaseAuth());
        } catch {
          // Nothing else to do; the UI already reflects the failure.
        }
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const logout = async () => {
    try {
      await signOut(getFirebaseAuth());
    } finally {
      localStorage.removeItem('token');
      setUser(null);
      setToken(null);
      setAuthError('');
    }
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, authError, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
