// api-client.ts — Phase 0 §0.11 + server-architecture.md §4.5 CSRF.
// The single fetch wrapper used by all TanStack Query hooks.
// Sends credentials (httpOnly auth cookie) + X-CSRF-Token on mutations.
import { markApiAvailable, markApiUnavailable, markAuthFailure } from '@/lib/api-connectivity';

const API_BASE = '/api';
const REQUEST_TIMEOUT_MS = 10_000;
const READ_RETRY_DELAYS_MS = [250, 750];

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: { error: string; fields?: Record<string, string> },
  ) {
    super(body.error);
    this.name = 'ApiError';
  }
}

export class ApiTransportError extends Error {
  constructor(public kind: 'timeout' | 'network') {
    super(kind === 'timeout' ? 'The request timed out.' : 'The service is unavailable.');
    this.name = 'ApiTransportError';
  }
}

function getCsrfToken(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(/aarvethu_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

function buildHeaders(options?: RequestInit): Record<string, string> {
  const method = (options?.method || 'GET').toUpperCase();
  const isMutation = ['POST', 'PATCH', 'DELETE'].includes(method);
  // For multipart/form-data (FormData), the browser must set the Content-Type
  // with its own boundary — forcing application/json would break the upload.
  const isFormData = typeof FormData !== 'undefined' && options?.body instanceof FormData;
  const csrf = isMutation ? getCsrfToken() : undefined;
  return {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    ...(options?.headers as Record<string, string> | undefined),
  };
}

function isSafeRead(options?: RequestInit): boolean {
  const method = (options?.method || 'GET').toUpperCase();
  return method === 'GET' || method === 'HEAD';
}

function retryDelay(attempt: number): number {
  const delay = READ_RETRY_DELAYS_MS[attempt] || 0;
  return Math.round(delay * (0.8 + Math.random() * 0.4));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithDeadline(path: string, options?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const signal = options?.signal;
  const abortFromCaller = () => controller.abort();

  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', abortFromCaller, { once: true });

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      headers: buildHeaders(options),
      signal: controller.signal,
    });
    // A response proves the API is reachable, but only 2xx responses should
    // wake realtime recovery. Treating 401/403/500 as "success" creates a
    // ticket → refresh → ticket loop while a session is dead.
    markApiAvailable(response.ok);
    return response;
  } catch (error) {
    if (signal?.aborted && !timedOut) throw error;
    throw new ApiTransportError(timedOut ? 'timeout' : 'network');
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}
 
async function tryRefresh(): Promise<boolean> {
  try {
    const res = await fetchWithDeadline('/auth/refresh', { method: 'POST' });
    return res.ok;
  } catch (error) {
    if (error instanceof ApiTransportError) markApiUnavailable();
    return false;
  }
}

// Single-flight guard: the server rotates the refresh token on use, so
// concurrent 401s (bootstrap: me + profile + notifications) must share ONE
// refresh call — the first to run wins, the rest await its outcome. Without
// this, racing refreshes invalidate each other's one-time tokens.
let refreshInFlight: Promise<boolean> | null = null;

function refreshOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = tryRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function requestWithReadRetry(path: string, options?: RequestInit): Promise<Response> {
  const attempts = isSafeRead(options) ? READ_RETRY_DELAYS_MS.length + 1 : 1;
  let lastError: ApiTransportError | undefined;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fetchWithDeadline(path, options);
    } catch (error) {
      if (!(error instanceof ApiTransportError)) throw error;
      lastError = error;
      if (attempt < attempts - 1) await sleep(retryDelay(attempt));
    }
  }

  markApiUnavailable();
  throw lastError || new ApiTransportError('network');
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await requestWithReadRetry(path, options);

  if (res.status === 401) {
    // Do not attempt a nested refresh when the failing request is itself the
    // refresh call — that would double-rotate the one-time token.
    const refreshed = path === '/auth/refresh' ? false : await refreshOnce();
    if (!refreshed) {
      markAuthFailure();
      throw new ApiError(401, { error: 'Unauthorized' });
    }
    const retry = await requestWithReadRetry(path, options);
    if (!retry.ok) throw new ApiError(retry.status, await retry.json());
    return retry.json() as Promise<T>;
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'request failed' }));
    throw new ApiError(res.status, body);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
