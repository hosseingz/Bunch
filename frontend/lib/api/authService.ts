/**
 * Client-Side Authentication Service
 *
 * CRITICAL BOUNDARY WARNING:
 * This module imports `apiClient.ts` (browser-only Axios instance).
 * It MUST NEVER be imported into React Server Components (RSC) or Server Actions.
 */

import { apiClient } from './apiClient';
import { API_ENDPOINTS } from './apiConfig';
import type { AuthUser, LoginPayload, RegisterPayload } from '@/types/api';

/**
 * Bootstraps the Django CSRF cookie (`csrftoken`) for subsequent mutating requests.
 */
export async function bootstrapCsrf(): Promise<void> {
  await apiClient.get(API_ENDPOINTS.auth.csrf);
}

/**
 * Registers a new user account and establishes HttpOnly auth cookies.
 */
export async function registerUser(payload: RegisterPayload): Promise<AuthUser> {
  const response = await apiClient.post<AuthUser>(API_ENDPOINTS.auth.register, payload);
  return response.data;
}

/**
 * Authenticates an existing user with email and password, setting HttpOnly auth cookies.
 */
export async function loginUser(payload: LoginPayload): Promise<AuthUser> {
  const response = await apiClient.post<AuthUser>(API_ENDPOINTS.auth.login, payload);
  return response.data;
}

/**
 * Revokes the current session on the backend and clears HttpOnly auth cookies.
 */
export async function logoutUser(): Promise<void> {
  await apiClient.post(API_ENDPOINTS.auth.logout);
}

/**
 * Fetches the currently authenticated user's profile from the backend.
 */
export async function fetchCurrentUser(): Promise<AuthUser> {
  const response = await apiClient.get<AuthUser>(API_ENDPOINTS.auth.me);
  return response.data;
}

