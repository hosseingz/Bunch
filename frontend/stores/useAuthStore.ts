/**
 * Zustand Authentication & Identity State Store
 *
 * CRITICAL SECURITY ENFORCEMENT:
 * - NO JWTs OR SENSITIVE CREDENTIALS IN LOCALSTORAGE!
 * - Raw JWTs remain strictly encapsulated inside HttpOnly cookies (`pod_access_token`, `pod_refresh_token`).
 * - Only safe, non-sensitive user profile metadata (`AuthUser`) may be persisted
 *   in `localStorage` to eliminate flash-of-unauthenticated-state (FOUC) during initial render.
 * - Listens for 'auth:session-expired' window event dispatched by `apiClient.ts` on refresh failure.
 */

import { create } from 'zustand';
import { getCsrfToken } from '@/lib/api/apiClient';
import {
  bootstrapCsrf,
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from '@/lib/api/authService';
import { extractErrorMessage, extractFieldErrors } from '@/lib/api/errorUtils';
import type { AuthUser, LoginPayload, RegisterPayload } from '@/types/api';

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  fieldErrors: Record<string, string[]>;

  /**
   * Sets active user state and caches non-sensitive profile metadata.
   */
  setAuth: (user: AuthUser) => void;

  /**
   * Clears in-memory auth state and eliminates cached profile metadata.
   */
  clearAuth: () => void;

  /**
   * Clears any stored authentication error messages.
   */
  clearErrors: () => void;

  /**
   * Bootstraps CSRF cookie, hydrates cached metadata, and verifies live session with DRF.
   */
  hydrateAuth: () => Promise<void>;

  /**
   * Authenticates a user and populates the store with the returned AuthUser.
   */
  login: (payload: LoginPayload) => Promise<AuthUser>;

  /**
   * Registers a new user and populates the store with the returned AuthUser.
   */
  register: (payload: RegisterPayload) => Promise<AuthUser>;

  /**
   * Executes remote DRF cookie-clearing logout and clears client state.
   */
  logout: () => Promise<void>;
}

const PROFILE_STORAGE_KEY = 'bunch_user_metadata';

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,
  fieldErrors: {},

  setAuth: (user: AuthUser) => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(user));
      } catch (err) {
        console.warn('Failed to cache user metadata to localStorage', err);
      }
    }
    set({
      user,
      isAuthenticated: true,
      isLoading: false,
      error: null,
      fieldErrors: {},
    });
  },

  clearAuth: () => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(PROFILE_STORAGE_KEY);
      } catch (err) {
        console.warn('Failed to remove user metadata from localStorage', err);
      }
    }
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      fieldErrors: {},
    });
  },

  clearErrors: () => {
    set({ error: null, fieldErrors: {} });
  },

  hydrateAuth: async () => {
    set({ isLoading: true });

    // Step 1: Optimistic fast hydration from non-sensitive local metadata
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (cached) {
          const parsedUser = JSON.parse(cached) as AuthUser;
          set({ user: parsedUser, isAuthenticated: true });
        }
      } catch (err) {
        console.warn('Failed to parse cached user metadata', err);
      }
    }

    // Step 2: Bootstrap CSRF cookie and validate live session against Django backend
    try {
      await bootstrapCsrf().catch(() => undefined);
      const user = await fetchCurrentUser();
      get().setAuth(user);
    } catch {
      // Unauthenticated (e.g. 401) or refresh expired: clear stale state cleanly
      get().clearAuth();
    } finally {
      set({ isLoading: false });
    }
  },

  login: async (payload: LoginPayload) => {
    set({ isLoading: true, error: null, fieldErrors: {} });
    try {
      if (!getCsrfToken()) {
        await bootstrapCsrf().catch(() => undefined);
      }
      const user = await loginUser(payload);
      get().setAuth(user);
      return user;
    } catch (err) {
      set({
        isLoading: false,
        error: extractErrorMessage(err),
        fieldErrors: extractFieldErrors(err),
      });
      throw err;
    }
  },

  register: async (payload: RegisterPayload) => {
    set({ isLoading: true, error: null, fieldErrors: {} });
    try {
      if (!getCsrfToken()) {
        await bootstrapCsrf().catch(() => undefined);
      }
      const user = await registerUser(payload);
      get().setAuth(user);
      return user;
    } catch (err) {
      set({
        isLoading: false,
        error: extractErrorMessage(err),
        fieldErrors: extractFieldErrors(err),
      });
      throw err;
    }
  },

  logout: async () => {
    set({ isLoading: true });
    try {
      await logoutUser();
    } catch (err) {
      console.warn('Backend logout encountered error; proceeding with local eviction', err);
    } finally {
      get().clearAuth();
    }
  },
}));

// Global listener for session termination dispatched by `apiClient.ts`
if (typeof window !== 'undefined') {
  window.addEventListener('auth:session-expired', () => {
    useAuthStore.getState().clearAuth();
  });
}

