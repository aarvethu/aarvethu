 // api-client.ts — Phase 0 §0.11 + server-architecture.md §4.5 CSRF.
 // The single fetch wrapper used by all TanStack Query hooks.
 // Sends credentials (httpOnly auth cookie) + X-CSRF-Token on mutations.
  const API_BASE = '/api';
 
 export class ApiError extends Error {
   constructor(
     public status: number,
     public body: { error: string; fields?: Record<string, string> },
   ) {
     super(body.error);
     this.name = 'ApiError';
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
 
  async function tryRefresh(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders({ method: 'POST' }),
      });
      return res.ok;
    } catch {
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

  export async function api<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      headers: buildHeaders(options),
    });

    if (res.status === 401) {
      // Do not attempt a nested refresh when the failing request is itself the
      // refresh call — that would double-rotate the one-time token.
      const refreshed = path === '/auth/refresh' ? false : await refreshOnce();
      if (!refreshed) throw new ApiError(401, { error: 'Unauthorized' });
     const retry = await fetch(`${API_BASE}${path}`, {
       ...options,
       credentials: 'include',
       cache: 'no-store',
       headers: buildHeaders(options),
     });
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
