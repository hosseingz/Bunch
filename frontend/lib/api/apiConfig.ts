/**
 * API Configuration & Dynamic Endpoint Resolver
 *
 * Provides runtime-aware base URL resolution and dynamically evaluated
 * API endpoint definitions. Prevents leaking internal Docker network names
 * to client-side bundles while avoiding NAT loopback failures during SSR.
 */

const API_VERSION = process.env.NEXT_PUBLIC_API_VERSION || 'v1';
const API_PREFIX = `/api/${API_VERSION}`;

/**
 * Resolves the appropriate API base URL based on the current execution runtime.
 *
 * - Server-side (Node.js / RSC): Uses INTERNAL_API_BASE_URL (e.g. 'http://backend:8000')
 *   with fallback to NEXT_PUBLIC_API_BASE_URL or 'http://localhost:8000' for host-level Next.js dev server.
 * - Client-side (Browser): Uses NEXT_PUBLIC_API_BASE_URL (defaults to public edge gateway or relative '')
 */
export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') {
    // Server-Side Execution (RSC, SSR, Route Handlers)
    return (
      process.env.INTERNAL_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      'http://localhost:8000'
    );
  }

  // Client-Side Execution (Browser CSR)
  return process.env.NEXT_PUBLIC_API_BASE_URL || '';
}

/**
 * Authoritative API Endpoint Registry.
 *
 * Utilizes JavaScript property getters to guarantee dynamic, request-time
 * resolution of getApiBaseUrl(). NEVER evaluate these endpoints at build-time.
 */
export const API_ENDPOINTS = {
  auth: {
    get csrf(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/auth/csrf/`;
    },
    get register(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/auth/register/`;
    },
    get login(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/auth/login/`;
    },
    get refresh(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/auth/token/refresh/`;
    },
    get logout(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/auth/logout/`;
    },
    get me(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/auth/me/`;
    },
  },
  projects: {
    get list(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/`;
    },
    get metrics(): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/metrics/`;
    },
    members(projectId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/members/`;
    },
    memberDetail(projectId: string, membershipId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/members/${membershipId}/`;
    },
    tags(projectId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tags/`;
    },
    tasks(projectId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tasks/`;
    },
    taskDetail(projectId: string, taskId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tasks/${taskId}/`;
    },
    taskChecklist(projectId: string, taskId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tasks/${taskId}/checklist/`;
    },
    taskChecklistItem(projectId: string, taskId: string, itemId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tasks/${taskId}/checklist/${itemId}/`;
    },
    taskTags(projectId: string, taskId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tasks/${taskId}/tags/`;
    },
    taskTagRemove(projectId: string, taskId: string, tagId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tasks/${taskId}/tags/${tagId}/`;
    },
    taskWorkLogs(projectId: string, taskId: string): string {
      return `${getApiBaseUrl()}${API_PREFIX}/projects/${projectId}/tasks/${taskId}/work-logs/`;
    },
  },
  health: {
    get check(): string {
      return `${getApiBaseUrl()}/api/health/`;
    },
  },
} as const;

