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
}

const AuthContext = createContext<AuthContextValue | null>(null);

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Restores authenticated session on initial application load or tab mount.
   * Calls /api/auth/refresh through single-flight coordinator (using HttpOnly cookie).
   */
  const restoreSession = useCallback(async () => {
    setIsLoading(true);
    try {
      // 1. Attempt token acquisition via single-flight refresh coordinator
      const token = await defaultRefreshCoordinator.getValidAccessToken();
      if (!token) {
        setUser(null);
        setIsAuthenticated(false);
        setIsLoading(false);
        return;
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
      } else {
        clearAccessToken();
        setUser(null);
        setIsAuthenticated(false);
      }
    } catch {
      // Silent failure on session restoration (user simply remains unauthenticated)
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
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

    restoreSession();
    return () => unsubscribe();
  }, [restoreSession]);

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
