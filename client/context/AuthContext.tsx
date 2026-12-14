'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import {
  ApiError,
  apiFetch,
  createFirebaseSession,
  setAuthTokenProvider,
} from '@/lib/api';

export type UserRole = 'student' | 'faculty' | 'admin';

export interface User {
  _id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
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
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Per-browser record that this Firebase account was already provisioned.
 *
 * `POST /auth/session` is rate limited (10 attempts / 15 min / IP) because it
 * accepts a bearer token. Calling it on every page load spent that budget on
 * ordinary navigation, so after a handful of loads the server answered 429 and
 * the app treated it as a provisioning failure and signed the learner out.
 * One call per browser+account is enough: the server is idempotent, and the
 * account already exists. The role is stored with the flag because the UI reads
 * it for the admin entry; the server still authorises from the database.
 */
const SESSION_FLAG_PREFIX = 'cv:session:';

interface CachedSession {
  role?: UserRole;
  emailVerified?: boolean;
}

const readCachedSession = (uid: string): CachedSession | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_FLAG_PREFIX + uid);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSession;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return null;
  }
};

const writeCachedSession = (uid: string, session: CachedSession): void => {
  try {
    window.localStorage.setItem(SESSION_FLAG_PREFIX + uid, JSON.stringify(session));
  } catch {
    // Storage full or blocked: the next load simply calls /auth/session again.
  }
};

/** A 429/5xx/transport failure says nothing about the identity itself. */
const isTransientFailure = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.status === 0 || error.status === 429 || error.status >= 500);

const toRole = (value: unknown): UserRole | undefined =>
  value === 'student' || value === 'faculty' || value === 'admin' ? value : undefined;

/**
 * Builds the view model the existing screens expect from the Firebase account.
 * Profile fields stay empty until the learner completes onboarding; nothing is
 * invented here.
 */
const toAppUser = (
  firebaseUser: FirebaseUser,
  serverUser: Record<string, unknown> = {},
  fallbackRole?: UserRole
): User => {
  const text = (field: string, fallback = ''): string =>
    typeof serverUser[field] === 'string' ? (serverUser[field] as string) : fallback;
  const role = toRole(serverUser.role) ?? fallbackRole;
  const knownTechnologies = Array.isArray(serverUser.knownTechnologies)
    ? serverUser.knownTechnologies.filter((technology): technology is string => typeof technology === 'string')
    : [];

  return {
    _id: firebaseUser.uid,
    fullName:
      text('fullName', firebaseUser.displayName?.trim() || firebaseUser.email?.split('@')[0] || 'Engineer'),
    email: text('email', firebaseUser.email ?? ''),
    emailVerified: serverUser.emailVerified !== false,
    college: text('college'),
    department: text('department'),
    year: text('year'),
    preferredLanguage: text('preferredLanguage', 'English'),
    onboarded: typeof serverUser.onboarded === 'boolean' ? serverUser.onboarded : true,
    ...(role ? { role } : {}),
    avatarUrl: text('avatarUrl'),
    careerGoal: text('careerGoal'),
    experienceLevel: text('experienceLevel'),
    knownTechnologies,
    learningLanguage: text('learningLanguage'),
  };
};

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

        // Already provisioned on this browser: adopt the session without
        // spending a request (and a rate-limit slot) on every navigation.
        const cached = readCachedSession(firebaseUser.uid);
        if (cached) {
          try {
            const response = await apiFetch<{ user: Record<string, unknown> }>('/auth/me');
            if (cancelled) return;

            const appUser = toAppUser(firebaseUser, response.user ?? {}, toRole(cached.role));
            writeCachedSession(firebaseUser.uid, {
              role: appUser.role,
              emailVerified: appUser.emailVerified,
            });
            setUser(appUser);
            setToken(idToken);
            setAuthError('');
            setLoading(false);
            return;
          } catch (error) {
            if (!(error instanceof ApiError) || error.code !== 'EMAIL_VERIFICATION_REQUIRED') {
              throw error;
            }

            if (cancelled) return;
            const unverifiedUser = toAppUser(
              firebaseUser,
              { emailVerified: false },
              toRole(cached.role)
            );
            writeCachedSession(firebaseUser.uid, {
              role: unverifiedUser.role,
              emailVerified: false,
            });
            setUser(unverifiedUser);
            setToken(idToken);
            setAuthError('');
            setLoading(false);
            return;
          }
        }

        // The API provisions (or links) the MongoDB account idempotently. A
        // failure here must not look like a successful login.
        const session = await createFirebaseSession(idToken);
        if (cancelled) return;

        const serverUser = session.user ?? {};
        const role = toRole(serverUser.role);
        const appUser = toAppUser(firebaseUser, serverUser, role);
        writeCachedSession(firebaseUser.uid, {
          role,
          emailVerified: appUser.emailVerified,
        });

        setUser(appUser);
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

        // A transient failure (429, 5xx, unreachable API) is not proof that the
        // identity is invalid, so the Firebase session is kept and the next load
        // retries. Only a real authentication/ownership failure signs out, which
        // keeps Firebase and the application in agreement.
        if (isTransientFailure(error)) return;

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
    const firebaseUser = getFirebaseAuth().currentUser;
    if (firebaseUser) {
      writeCachedSession(firebaseUser.uid, {
        role: updatedUser.role,
        emailVerified: updatedUser.emailVerified,
      });
    }
  };

  const refreshSession = async (): Promise<void> => {
    const firebaseUser = getFirebaseAuth().currentUser;
    if (!firebaseUser) {
      throw new ApiError('Sign in again to continue.', 401, 'UNAUTHORIZED');
    }

    const idToken = await firebaseUser.getIdToken();
    const session = await createFirebaseSession(idToken);
    const role = toRole(session.user.role);
    const appUser = toAppUser(firebaseUser, session.user, role);

    writeCachedSession(firebaseUser.uid, {
      role,
      emailVerified: appUser.emailVerified,
    });
    setUser(appUser);
    setToken(idToken);
    setAuthError('');
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, authError, logout, updateUser, refreshSession }}
    >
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
