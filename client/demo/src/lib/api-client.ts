// api-client.ts — Phase 0 §0.11 + server-architecture.md §4.5 CSRF.
// The single request module used by all TanStack Query hooks. api() handles
// ordinary requests; apiUpload() uses XHR only where browser upload progress
// is required by the college media dialog (AGENTS.md §3.5).
// Sends credentials (httpOnly auth cookie) + X-CSRF-Token on mutations.
//
// Silent refresh is single-flight AND latched (§5.5): once /auth/refresh returns
// 401/403, later 401s fail fast without another refresh until a session is
// re-established — a burst of dead-session 401s produces at most one refresh.
import { markApiAvailable, markApiUnavailable, markAuthFailure } from '@/lib/api-connectivity';
import { hasSessionCookie } from '@/lib/session-cookie';
import { newRequestId } from '@/lib/incident';
import type { GatewayErrorCode, GatewayErrorEnvelope } from '@/contracts/gateway-contracts';
import { dataSource } from '@/services/config';
import { mockFetch, mockUpload } from '@/lib/mock-api';

// The generated contract (server/cmd/contractgen → shared/contracts) is the one
// source for the error envelope. CODE_TO_STATUS is exhaustive by construction:
// a new Go error code regenerates GatewayErrorCode, and the missing key fails
// `tsc --noEmit` here instead of shipping a code the client cannot classify
// (verification constitution §9.3).
const CODE_TO_STATUS: Record<GatewayErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  GONE: 410,
  PAYLOAD_TOO_LARGE: 413,
  PRECONDITION_REQUIRED: 428,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
};

// isGatewayCode narrows an arbitrary server string to the generated union;
// server-only codes (ROLE_MISMATCH, INSTITUTIONAL_EMAIL_REQUIRED, the deployment
// config codes) deliberately stay outside it.
export function isGatewayCode(code: string | undefined): code is GatewayErrorCode {
  return code !== undefined && Object.prototype.hasOwnProperty.call(CODE_TO_STATUS, code);
}

// retryableGatewayCode reports whether a generated code is transient: a 5xx or a
// 429 may be retried, a 4xx may not.
export function retryableGatewayCode(code: string | undefined): boolean {
  if (!isGatewayCode(code)) return false;
  const status = CODE_TO_STATUS[code];
  return status >= 500 || status === 429;
}

// GatewayBody is the parsed shape shared by ApiError and RateLimitError.
type GatewayBody = {
  error: string;
  fields?: Record<string, string>;
  /** Generated envelope code, when the server sent one (GatewayErrorCode). */
  code?: string;
  /** Post-credential role hint (ROLE_MISMATCH) — the account's actual role. */
  actualRole?: string;
};

const API_BASE = '/api';
const REQUEST_TIMEOUT_MS = 10_000;
// Self-authenticating bootstrap POSTs get extra headroom: the first credential
// request after an idle period can pay a scale-to-zero database wake on top of
// the normal login cost, so a 15s deadline avoids a spurious client abort while
// every other route keeps the tighter 10s guard.
const AUTH_TIMEOUT_MS = 15_000;
const READ_RETRY_DELAYS_MS = [250, 750];
// One retry for a timed-out auth bootstrap POST. The aborted first attempt
// still runs server-side and warms the dependency, so the retry lands on a warm
// path. Only a timeout is retried — a hard network failure is surfaced for the
// user to retry explicitly.
const AUTH_RETRY_DELAY_MS = 500;

// Self-authenticating bootstrap routes. A 401 from one of these is a credential
// outcome (wrong password, invalid OTP, suspended account), not a dead-session
// signal — so api() must surface the server's real error body directly instead
// of attempting a refresh or flagging an auth failure. Mirrors the server's
// IsIdentitySelfAuthPath list (server/internal/platform/middleware).
const AUTH_SELF_401 = new Set([
  '/auth/register',
  '/auth/email/check',
  '/auth/email/otp/request',
  '/auth/email/otp/verify',
  '/auth/email/verify/request',
  '/auth/email/verify/confirm',
  '/auth/google/mint',
]);

// A 428 means the session is valid but the student must verify its mobile
// before the resource may be used. api() still surfaces the error, but also
// broadcasts this event so the app can route to /verify-mobile exactly once.
export const MOBILE_REQUIRED_EVENT = 'aarvethu:mobile-required';

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: GatewayBody,
    /** Public incident reference (X-Incident-Id) for 5xx, when present. */
    public incidentId?: string,
    /** Correlation id (X-Request-ID) for support triage. */
    public requestId?: string,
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

// A 429 carries the server's Retry-After as retryAfterMs so callers (and the
// query retry policy) can wait exactly one window instead of giving up — a
// rate-limited read is transient, not terminal.
export class RateLimitError extends ApiError {
  constructor(public retryAfterMs: number, body: GatewayBody) {
    super(429, body);
    this.name = 'RateLimitError';
  }
}

// parseRetryAfterMs reads Retry-After in either delta-seconds or HTTP-date form.
// Returns 0 when absent/unparseable.
function parseRetryAfterMs(res: Response): number {
  const raw = res.headers.get('Retry-After');
  if (!raw) return 0;
  const seconds = Number.parseInt(raw, 10);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(raw);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  return 0;
}

export type UploadProgress = { loaded: number; total: number; percent: number };

// readErrorBody turns a non-2xx Response into an ApiError body. A JSON body with
// a string `error` is surfaced verbatim; anything else (an HTML/text 404 page,
// an empty body, malformed JSON) becomes an HTTP-status message so a stale
// server or missing route self-diagnoses in the UI instead of the opaque
// "request failed".
async function readErrorBody(res: Response): Promise<GatewayBody> {
  const fallback = { error: `Request failed (HTTP ${res.status}).` };
  try {
    // RawErrorBody anchors the parse on the generated envelope: `error` is the
    // historical field, `code` the generated union, `fields`/`actualRole` the
    // per-domain additions (verification constitution §9.3).
    const body = (await res.json()) as Partial<GatewayErrorEnvelope> & {
      fields?: Record<string, string>;
      actualRole?: unknown;
    };
    if (body && typeof body === 'object' && typeof body.error === 'string') {
      return {
        error: body.error,
        fields: body.fields,
        code: typeof body.code === 'string' ? body.code : undefined,
        actualRole: typeof body.actualRole === 'string' ? body.actualRole : undefined,
      };
    }
  } catch {
    // Non-JSON body — keep the HTTP-status fallback.
  }
  return fallback;
}

// toApiError builds the client error for a non-2xx response, attaching the
// correlation/incident headers RequestID/the incident pipeline set. For a 5xx
// the raw server message is replaced with friendly copy plus the public
// reference code, so no internal detail ever reaches the UI (§1).
//
// Exception (user-directed 2026-12-08): an auth bootstrap route answers a 5xx
// with a code ONLY when it is describing this deployment's configuration
// (SMTP_NOT_CONFIGURED, BRIDGE_SECRET_MISSING, QA_FLAG_OFF …), and that message
// is written for the person reading it. Masking it turned every one of those
// into the same unactionable sentence, so the server's own words are kept for
// those paths — everything else stays masked.
async function toApiError(res: Response, path?: string): Promise<ApiError> {
  const requestId = res.headers.get('X-Request-ID') || undefined;
  const incidentId = res.headers.get('X-Incident-Id') || undefined;
  const body = await readErrorBody(res);
  if (res.status >= 500) {
    const serverAuthored = Boolean(path && AUTH_SELF_401.has(path) && body.code);
    // Keep the friendly copy but preserve any machine-readable origin code
    // (e.g. GOOGLE_CLIENT_ID_MISSING / BRIDGE_SECRET_MISSING) so the UI can
    // render config-specific guidance instead of a generic failure.
    return new ApiError(
      res.status,
      {
        error: serverAuthored
          ? body.error
          : incidentId
            ? `Something went wrong on our side. Reference: ${incidentId}`
            : 'Something went wrong on our side. Please try again.',
        code: body.code,
      },
      incidentId,
      requestId,
    );
  }
  return new ApiError(res.status, body, incidentId, requestId);
}

// apiErrorMessage renders the server's named reason plus the correlation id for
// support triage. Admin panels use it for both reads and mutations so a
// validation 4xx never collapses into generic copy (the server is the
// authoritative validator, trust rule §3.4; §3.11 correlation).
export function apiErrorMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiError) {
    const ref = e.requestId ? ` (ref ${e.requestId})` : '';
    return `${e.body.error}${ref}`;
  }
  return e instanceof Error ? e.message : fallback;
}

// apiErrorFields exposes the server's per-field validation map (if any) so a
// form can highlight the exact input the server rejected.
export function apiErrorFields(e: unknown): Record<string, string> {
  return e instanceof ApiError && e.body.fields ? e.body.fields : {};
}

function getCsrfToken(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(/aarvethu_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

function buildHeaders(options?: RequestInit): Record<string, string> {
  const method = (options?.method || 'GET').toUpperCase();
  // PUT is a mutation too (PUT /college/categories, PUT /college/food-menu/{day})
  // and carries the same double-submit pair the server now requires — omitting it
  // here would 403 every PUT.
  const isMutation = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method);
  // For multipart/form-data (FormData), the browser must set the Content-Type
  // with its own boundary — forcing application/json would break the upload.
  const isFormData = typeof FormData !== 'undefined' && options?.body instanceof FormData;
  const csrf = isMutation ? getCsrfToken() : undefined;
  return {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    // Correlation id: lets a user-quoted incident join to this exact request.
    'X-Request-ID': newRequestId(),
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
  if (dataSource === 'local') return mockFetch(path, options);
  const controller = new AbortController();
  let timedOut = false;
  const timeoutMs = AUTH_SELF_401.has(path) ? AUTH_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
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
 
// Once a refresh has definitively failed (401/403), every later 401 must not
// trigger another refresh until auth is re-established: a rotated/expired
// refresh token cannot recover within the same dead session, so repeating the
// call only spams the console (client-web-architecture §5.5). A transport error
// (timeout/network) must NOT set this latch — a network flap must not poison a
// still-valid session.
let refreshDefinitivelyFailed = false;

async function tryRefresh(): Promise<boolean> {
  try {
    const res = await fetchWithDeadline('/auth/refresh', { method: 'POST' });
    if (res.status === 401 || res.status === 403) refreshDefinitivelyFailed = true;
    if (res.ok) refreshDefinitivelyFailed = false;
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

// api() and apiUpload() share this 401 recovery: never refresh the refresh call
// itself, and honour the dead-session latch so a burst of 401s (ws/ticket,
// college/portal, upload) yields at most one refresh.
async function recoverFrom401(path: string): Promise<boolean> {
  if (path === '/auth/refresh' || refreshDefinitivelyFailed) return false;
  // No readable session cookie means there is no session to refresh; skip the
  // refresh call instead of firing an anonymous /auth/refresh 401.
  if (!hasSessionCookie()) return false;
  return refreshOnce();
}

async function requestWithReadRetry(path: string, options?: RequestInit): Promise<Response> {
  const safeRead = isSafeRead(options);
  const authSelfPost = AUTH_SELF_401.has(path) && !safeRead;
  const attempts = safeRead ? READ_RETRY_DELAYS_MS.length + 1 : authSelfPost ? 2 : 1;
  let lastError: ApiTransportError | undefined;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await fetchWithDeadline(path, options);
    } catch (error) {
      if (!(error instanceof ApiTransportError)) throw error;
      lastError = error;
      // Auth bootstrap POSTs retry a timeout once; a hard network failure is
      // not retried (the user retries that explicitly).
      if (authSelfPost && error.kind !== 'timeout') break;
      if (attempt < attempts - 1) {
        await sleep(authSelfPost ? AUTH_RETRY_DELAY_MS : retryDelay(attempt));
      }
    }
  }

  markApiUnavailable();
  throw lastError || new ApiTransportError('network');
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await requestWithReadRetry(path, options);

  // Dev-only triage for deterministic 4xx (validation, CSRF, bad UUIDs): log the
  // method, path, status and server body so a named server reason is visible
  // without a debugger. Never runs in production.
  if (process.env.NODE_ENV !== 'production' && res.status >= 400 && res.status < 500) {
    res
      .clone()
      .json()
      .then((body) => console.debug('[api]', options?.method || 'GET', path, res.status, body))
      .catch(() => console.debug('[api]', options?.method || 'GET', path, res.status, '<non-JSON body>'));
  }

  if (res.status === 401) {
    // A 401 on a self-authenticating bootstrap route is a credential outcome,
    // not a dead session — surface the server's real error (e.g. "invalid email
    // or password", "invalid OTP") directly, with no refresh or auth-failure
    // side effects.
    if (AUTH_SELF_401.has(path)) {
      throw await toApiError(res, path);
    }
    // Do not attempt a nested refresh when the failing request is itself the
    // refresh call — that would double-rotate the one-time token. Once a refresh
    // has definitively failed, skip it entirely and fail fast so a burst of 401s
    // (ws/ticket, college/portal, …) cannot produce a burst of refresh 401s.
    const refreshed = await recoverFrom401(path);
    if (!refreshed) {
      markAuthFailure();
      throw new ApiError(401, { error: 'Unauthorized' });
    }
    const retry = await requestWithReadRetry(path, options);
    if (!retry.ok) throw await toApiError(retry, path);
    return retry.json() as Promise<T>;
  }

  // A 429 is transient. For a safe read, wait out a short Retry-After once and
  // retry — this absorbs a window boundary without a manual reload. Never retry
  // a mutation, and never wait out a long window here (the query retry policy
  // handles that with the full retryAfterMs).
  if (res.status === 429) {
    const retryAfterMs = parseRetryAfterMs(res);
    if (isSafeRead(options) && retryAfterMs > 0 && retryAfterMs <= 5000) {
      await sleep(retryAfterMs);
      const retry = await requestWithReadRetry(path, options);
      if (retry.ok) {
        if (retry.status === 204) return undefined as T;
        return retry.json() as Promise<T>;
      }
      if (retry.status === 429) {
        throw new RateLimitError(parseRetryAfterMs(retry), await readErrorBody(retry));
      }
      throw new ApiError(retry.status, await readErrorBody(retry));
    }
    throw new RateLimitError(retryAfterMs, await readErrorBody(res));
  }

  if (!res.ok) {
    if (res.status === 428 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(MOBILE_REQUIRED_EVENT));
    }
    throw await toApiError(res, path);
  }

  // A successful self-authenticating route means a fresh session was just
  // established, so clear the dead-session latch and allow future refreshes.
  if (AUTH_SELF_401.has(path)) refreshDefinitivelyFailed = false;

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// XMLHttpRequest is intentionally limited to file uploads: fetch does not
// expose cross-browser request-body progress events. Error classes, CSRF
// handling, and silent 401 recovery match api(): a 401 triggers the shared
// single-flight refresh (recoverFrom401) and at most one upload retry, so a
// short-lived aarvethu_at can never turn a recoverable upload into a logout.
type UploadResult<T> = {
  status: number;
  parsed?: T & { error?: string; fields?: Record<string, string> };
  incidentId?: string;
  requestId?: string;
};

function sendUploadOnce<T>(
  path: string,
  form: FormData,
  totalSize: number,
  onProgress?: (progress: UploadProgress) => void,
): Promise<UploadResult<T>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open('POST', `${API_BASE}${path}`);
    xhr.withCredentials = true;
    xhr.timeout = REQUEST_TIMEOUT_MS;
    xhr.setRequestHeader('X-Request-ID', newRequestId());
    const csrf = getCsrfToken();
    if (csrf) xhr.setRequestHeader('X-CSRF-Token', csrf);

    xhr.upload.onprogress = (event) => {
      const total = event.lengthComputable ? event.total : totalSize;
      const percent = total > 0 ? Math.min(99, Math.round((event.loaded / total) * 100)) : 0;
      onProgress?.({ loaded: Math.min(event.loaded, total), total, percent });
    };
    xhr.onerror = () => {
      markApiUnavailable();
      reject(new ApiTransportError('network'));
    };
    xhr.ontimeout = () => {
      markApiUnavailable();
      reject(new ApiTransportError('timeout'));
    };
    xhr.onload = () => {
      markApiAvailable(xhr.status >= 200 && xhr.status < 300);
      const parsed = xhr.responseText
        ? (() => {
            try { return JSON.parse(xhr.responseText) as T & { error?: string; fields?: Record<string, string> }; }
            catch { return undefined; }
          })()
        : undefined;
      resolve({
        status: xhr.status,
        parsed,
        incidentId: xhr.getResponseHeader('X-Incident-Id') || undefined,
        requestId: xhr.getResponseHeader('X-Request-ID') || undefined,
      });
    };
    xhr.send(form);
  });
}

// apiUpload() reuses api()'s refresh semantics: a non-self-auth 401 runs the one
// shared refreshOnce() and retries the upload exactly once; if the refresh fails
// (or the retry 401s again) the session is dead and markAuthFailure() fires,
// matching api(). The latch inside recoverFrom401 keeps a dead session from
// producing a refresh storm.
async function uploadWithRefresh<T>(
  path: string,
  form: FormData,
  totalSize: number,
  onProgress?: (progress: UploadProgress) => void,
): Promise<T> {
  if (dataSource === 'local') {
    const value = await mockUpload<T>(path, form);
    onProgress?.({ loaded: totalSize, total: totalSize, percent: 100 });
    return value;
  }
  let result = await sendUploadOnce<T>(path, form, totalSize, onProgress);

  if (result.status === 401 && !AUTH_SELF_401.has(path)) {
    const refreshed = await recoverFrom401(path);
    if (!refreshed) {
      markAuthFailure();
      throw new ApiError(401, { error: 'Unauthorized' });
    }
    result = await sendUploadOnce<T>(path, form, totalSize, onProgress);
  }

  if (result.status < 200 || result.status >= 300) {
    if (result.status === 401) markAuthFailure();
    if (result.status >= 500) {
      throw new ApiError(
        result.status,
        {
          error: result.incidentId
            ? `Something went wrong on our side. Reference: ${result.incidentId}`
            : 'Something went wrong on our side. Please try again.',
        },
        result.incidentId,
        result.requestId,
      );
    }
    const body =
      result.parsed && typeof result.parsed === 'object' && 'error' in result.parsed
        ? { error: result.parsed.error || `Request failed (HTTP ${result.status}).`, fields: result.parsed.fields }
        : { error: `Request failed (HTTP ${result.status}).` };
    throw new ApiError(result.status, body, result.incidentId, result.requestId);
  }

  onProgress?.({ loaded: totalSize, total: totalSize, percent: 100 });
  return result.parsed as T;
}

export async function apiUpload<T>(
  path: string,
  file: File,
  onProgress?: (progress: UploadProgress) => void,
): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  return uploadWithRefresh<T>(path, form, file.size, onProgress);
}

// apiUploadForm() posts a multipart form with extra text fields alongside the
// file (server handlers require e.g. document_type, item_code or agreement
// version in the same request).
export async function apiUploadForm<T>(
  path: string,
  fields: Record<string, string>,
  file: File,
  onProgress?: (progress: UploadProgress) => void,
): Promise<T> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append('file', file);
  return uploadWithRefresh<T>(path, form, file.size, onProgress);
}
