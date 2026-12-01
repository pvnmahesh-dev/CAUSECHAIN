'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from 'react';
import {
  getAccessToken,
  setAccessToken,
  clearAccessToken,
  subscribeToTokenChanges,
} from './tokenManager';
import { defaultRefreshCoordinator } from './tokenRefreshCoordinator';
import { resolveApiUrl } from '@/lib/config/apiUrl';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  globalRole: string;
  avatarUrl?: string | null;
  isActive?: boolean;
  createdAt?: string;
}

export interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  clearError: () => void;
  restoreSession: () => Promise<boolean>;
  initiateGoogleLogin: (redirect?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const API_BASE = resolveApiUrl();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Restores authenticated session on initial application load or tab mount.
   * Calls /api/auth/refresh through single-flight coordinator (using HttpOnly cookie).
   */
  const restoreSession = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    try {
      // 1. Attempt token acquisition via single-flight refresh coordinator
      const token = await defaultRefreshCoordinator.getValidAccessToken();
      if (!token) {
        setUser(null);
        setIsAuthenticated(false);
        setIsLoading(false);
        return false;
      }

      // 2. Fetch authenticated profile from authoritative /api/auth/me endpoint
      const res = await fetch(`${API_BASE}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setIsAuthenticated(true);
        return true;
      } else {
        clearAccessToken();
        setUser(null);
        setIsAuthenticated(false);
        return false;
      }
    } catch {
      // Silent failure on session restoration (user simply remains unauthenticated)
      setUser(null);
      setIsAuthenticated(false);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const initiateGoogleLogin = useCallback(async (redirect?: string) => {
    try {
      const url = new URL('/api/auth/google', API_BASE);
      if (redirect) {
        url.searchParams.set('redirect', redirect);
      }
      window.location.href = url.toString();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to initiate Google sign-in';
      setError(msg);
    }
  }, []);

  // Listen to in-memory token clears (e.g. from single-flight expiration or logout)
  useEffect(() => {
    const unsubscribe = subscribeToTokenChanges((token) => {
      if (!token) {
        setUser(null);
        setIsAuthenticated(false);
      }
    });

    let active = true;
    const initializeSession = async () => {
      try {
        const token = await defaultRefreshCoordinator.getValidAccessToken();
        if (!active) return;
        if (!token) {
          setUser(null);
          setIsAuthenticated(false);
          return;
        }

        const res = await fetch(`${API_BASE}/api/auth/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        });

        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { user: UserProfile };
          setUser(data.user);
          setIsAuthenticated(true);
        } else {
          clearAccessToken();
          setUser(null);
          setIsAuthenticated(false);
        }
      } catch {
        if (!active) return;
        setUser(null);
        setIsAuthenticated(false);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void initializeSession();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  /**
   * Logs in with email and password.
   */
  const login = async (email: string, password: string): Promise<void> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        credentials: 'include', // Includes HttpOnly cookies
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Login failed. Please check your credentials.');
      }

      // Store access token strictly in JavaScript closure memory
      setAccessToken(data.accessToken);
      setUser(data.user);
      setIsAuthenticated(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Login failed.';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Registers a new user account.
   */
  const register = async (name: string, email: string, password: string): Promise<void> => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Registration failed.');
      }

      setAccessToken(data.accessToken);
      setUser(data.user);
      setIsAuthenticated(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed.';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Logs out the current session and clears in-memory credentials.
   */
  const logout = async (): Promise<void> => {
    setIsLoading(true);
    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } catch {
      // Continue cleanup even if network request fails
    } finally {
      clearAccessToken();
      setUser(null);
      setIsAuthenticated(false);
      setIsLoading(false);
    }
  };

  /**
   * Logs out all active sessions across all devices for the current user.
   */
  const logoutAll = async (): Promise<void> => {
    setIsLoading(true);
    try {
      const token = getAccessToken();
      await fetch(`${API_BASE}/api/auth/logout-all`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } catch {
      // Continue cleanup
    } finally {
      clearAccessToken();
      setUser(null);
      setIsAuthenticated(false);
      setIsLoading(false);
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        error,
        login,
        register,
        logout,
        logoutAll,
        clearError,
        restoreSession,
        initiateGoogleLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
