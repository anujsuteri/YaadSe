import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiRequestJson } from '@/lib/apiClient';
import { registerRefreshHandler, setAccessToken } from '@/lib/authToken';
import { clearAllDashboardCache } from '@/lib/dashboardCache';

export interface UserProfile {
  id: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  phone: string;
  preferredLanguage: string;
  timezone: string;
  isAdmin: boolean;
  isDemo?: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

interface SignupResult {
  needsEmailVerification: boolean;
  message?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<UserProfile>;
  loginAsDemo: () => Promise<UserProfile>;
  sendMagicLink: (email: string) => Promise<string>;
  resendVerification: (email: string) => Promise<string>;
  exchangeSessionFromLink: (params: {
    accessToken: string;
    refreshToken?: string;
    rememberMe?: boolean;
  }) => Promise<UserProfile>;
  signup: (params: {
    fullName: string;
    email: string;
    password: string;
    acceptedTerms: boolean;
  }) => Promise<SignupResult>;
  logout: (options?: { everywhere?: boolean }) => Promise<void>;
  refreshSession: () => Promise<string | null>;
  updateProfile: (params: {
    fullName: string;
    phone: string;
    preferredLanguage: string;
    timezone: string;
  }) => Promise<UserProfile>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string>;
  deleteAccount: (confirmText: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function clearRuntimeApiCache(): Promise<void> {
  clearAllDashboardCache();
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      await window.caches.delete('yaadse-api-read-cache');
    }
  } catch {
    // Cache cleanup is best-effort.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const inFlightRefreshRef = useRef<Promise<string | null> | null>(null);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const promise = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'X-Requested-With': 'YaadSe',
          },
        });
        if (!res.ok) {
          setAccessToken(null);
          setUser(null);
          return null;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          accessToken?: string;
          user?: UserProfile;
        };
        if (data.ok && data.accessToken && data.user) {
          setAccessToken(data.accessToken);
          setUser(data.user);
          return data.accessToken;
        }
        setAccessToken(null);
        setUser(null);
        return null;
      } catch {
        setAccessToken(null);
        setUser(null);
        return null;
      } finally {
        inFlightRefreshRef.current = null;
      }
    })();

    inFlightRefreshRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    registerRefreshHandler(refreshSession);
    return () => registerRefreshHandler(null);
  }, [refreshSession]);

  useEffect(() => {
    let active = true;
    void refreshSession().finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const login = useCallback(
    async (email: string, password: string, rememberMe = true): Promise<UserProfile> => {
      const data = await apiRequestJson<{
        ok: true;
        accessToken: string;
        user: UserProfile;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, rememberMe }),
      });
      clearAllDashboardCache();
      setAccessToken(data.accessToken);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const loginAsDemo = useCallback(async (): Promise<UserProfile> => {
    const data = await apiRequestJson<{
      ok: true;
      accessToken: string;
      user: UserProfile;
    }>('/api/auth/demo', {
      method: 'POST',
    });
    clearAllDashboardCache();
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  }, []);

  const sendMagicLink = useCallback(async (email: string): Promise<string> => {
    const data = await apiRequestJson<{ ok: true; message?: string }>('/api/auth/magic-link', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return (
      data.message ||
      'If an account exists for that email address, we sent a one-click sign-in link.'
    );
  }, []);

  const resendVerification = useCallback(async (email: string): Promise<string> => {
    const data = await apiRequestJson<{ ok: true; message?: string }>(
      '/api/auth/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    );
    return (
      data.message ||
      'If your account is still awaiting confirmation, we sent a fresh verification email.'
    );
  }, []);

  const exchangeSessionFromLink = useCallback(
    async (params: {
      accessToken: string;
      refreshToken?: string;
      rememberMe?: boolean;
    }): Promise<UserProfile> => {
      const data = await apiRequestJson<{
        ok: true;
        accessToken: string;
        user: UserProfile;
      }>('/api/auth/exchange-session', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      setAccessToken(data.accessToken);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const signup = useCallback(
    async (params: {
      fullName: string;
      email: string;
      password: string;
      acceptedTerms: boolean;
    }): Promise<SignupResult> => {
      const data = await apiRequestJson<{
        ok: true;
        needsEmailVerification: boolean;
        accessToken?: string;
        user?: UserProfile;
        message?: string;
      }>('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify(params),
      });

      if (!data.needsEmailVerification && data.accessToken && data.user) {
        setAccessToken(data.accessToken);
        setUser(data.user);
        return { needsEmailVerification: false };
      }

      return {
        needsEmailVerification: true,
        message:
          data.message ||
          'Account created. Check your email inbox to confirm your address before signing in.',
      };
    },
    []
  );

  const logout = useCallback(async (options?: { everywhere?: boolean }): Promise<void> => {
    try {
      await apiRequestJson('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ everywhere: Boolean(options?.everywhere) }),
      });
    } catch {
      // Clear local session state even if network is unavailable.
    } finally {
      setAccessToken(null);
      setUser(null);
      await clearRuntimeApiCache();
    }
  }, []);

  const updateProfile = useCallback(
    async (params: {
      fullName: string;
      phone: string;
      preferredLanguage: string;
      timezone: string;
    }): Promise<UserProfile> => {
      const data = await apiRequestJson<{ ok: true; user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(params),
      });
      setUser(data.user);
      return data.user;
    },
    []
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<string> => {
      const data = await apiRequestJson<{
        ok: true;
        accessToken?: string;
        message?: string;
      }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (data.accessToken) {
        setAccessToken(data.accessToken);
      }
      return data.message || 'Password updated successfully.';
    },
    []
  );

  const deleteAccount = useCallback(async (confirmText: string): Promise<void> => {
    await apiRequestJson('/api/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ confirmText }),
    });
    setAccessToken(null);
    setUser(null);
    await clearRuntimeApiCache();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      loginAsDemo,
      sendMagicLink,
      resendVerification,
      exchangeSessionFromLink,
      signup,
      logout,
      refreshSession,
      updateProfile,
      changePassword,
      deleteAccount,
    }),
    [
      user,
      loading,
      login,
      loginAsDemo,
      sendMagicLink,
      resendVerification,
      exchangeSessionFromLink,
      signup,
      logout,
      refreshSession,
      updateProfile,
      changePassword,
      deleteAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
