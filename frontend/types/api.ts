/**
 * Canonical API Type Definitions for Next.js and DRF Integration.
 *
 * Enforces strict typing across API boundaries, eliminating 'any' pollution
 * and ensuring field names strictly mirror DRF serializers.
 */

/**
 * Standardized DRF PageNumberPagination envelope.
 * Guaranteed shape for all pageable collection endpoints.
 */
export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/**
 * Standardized 3-part DRF Error Contract.
 * Produced by config.exceptions.api_exception_handler.
 */
export interface ApiError {
  /** High-level human-readable summary message. Always present as a string. */
  detail: string;
  /** Stable snake_case machine identifier (e.g. 'validation_error', 'token_refresh_required'). */
  code: string;
  /** Field-specific validation errors. Populated only on 400 validation failures. */
  fields?: Record<string, string[]>;
}

/** Alias preserved for compatibility with shared sync templates. */
export type ApiErrorResponse = ApiError;

/**
 * User profile metadata nested inside AuthUser (mirrors UserProfileSerializer).
 */
export interface AuthUserProfile {
  user_id: string;
  full_name: string;
  job_title: string;
  avatar_url: string;
}

/**
 * Authenticated user payload returned by /api/v1/auth/me/, /login/, and /register/
 * (mirrors UserMeSerializer).
 */
export interface AuthUser {
  id: string;
  email: string;
  is_active: boolean;
  created_at: string;
  profile: AuthUserProfile;
}

/**
 * Request payload for POST /api/v1/auth/login/.
 */
export interface LoginPayload {
  email: string;
  password: string;
}

/**
 * Request payload for POST /api/v1/auth/register/
 * (mirrors RegisterSerializer).
 */
export interface RegisterPayload {
  full_name: string;
  job_title?: string;
  email: string;
  password: string;
  confirm_password: string;
}

