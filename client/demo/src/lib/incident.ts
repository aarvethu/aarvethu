// incident.ts — client-side incident reporting (§6.1ag).
//
// The browser counterpart of the server pipeline: a fire-and-forget reporter
// used by React error boundaries, the global window handlers and the query
// provider. It must NEVER throw, never loop and never break the app it is
// observing — the server sanitisation is authoritative; the local redaction is
// a courtesy so obvious secrets do not even leave the browser.
//
// Dedupe is per browser session: the same fingerprint is reported at most once
// within DEDUPE_WINDOW_MS and at most SESSION_CAP reports total, so a render
// loop cannot flood the endpoint.

import { dataSource } from '@/services/config';

const REPORT_ENDPOINT = '/api/incidents';
const DEDUPE_WINDOW_MS = 60_000;
const SESSION_CAP = 5;

export interface IncidentPayload {
  message: string;
  stack?: string;
  errorType?: string;
  severity?: 'warn' | 'error' | 'critical';
  route?: string;
  component?: string;
  build?: string;
}

const reported = new Map<string, number>();
let reportCount = 0;

// newRequestId mints a correlation id for a fetch (crypto.randomUUID with a
// non-secure-context fallback).
export function newRequestId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return crypto.randomUUID();
    }
  } catch {
    /* fall through */
  }
  return `rid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// redact is a light, best-effort courtesy pass (the server re-redacts).
function redact(s: string): string {
  return s
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '<email>')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*\b/g, '<jwt>')
    .replace(/([?&](?:token|otp|code|key|secret|password)=)[^&\s]+/gi, '$1<redacted>')
    .slice(0, 4000);
}

function fingerprintOf(p: IncidentPayload): string {
  return `${p.errorType || 'error'}:${p.route || ''}:${(p.message || '').slice(0, 200)}`;
}

function shouldReport(fp: string): boolean {
  if (reportCount >= SESSION_CAP) return false;
  const now = Date.now();
  const last = reported.get(fp);
  if (last && now - last < DEDUPE_WINDOW_MS) return false;
  reported.set(fp, now);
  reportCount += 1;
  return true;
}

// reportIncident sends a sanitized incident report. It returns immediately; the
// request is keepalive so it survives a page unload. No caller branch depends
// on its outcome.
export function reportIncident(payload: IncidentPayload): void {
  if (typeof window === 'undefined') return;
  if (dataSource === 'local') return;
  const message = (payload.message || 'Unknown client error').toString();
  const fp = fingerprintOf({ ...payload, message });
  if (!shouldReport(fp)) return;

  const body = JSON.stringify({
    message: redact(message),
    stack: payload.stack ? redact(payload.stack) : undefined,
    error_type: payload.errorType || 'client_error',
    severity: payload.severity || 'error',
    route: payload.route || window.location.pathname,
    component: payload.component,
    build: payload.build,
  });

  try {
    void fetch(REPORT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Request-ID': newRequestId() },
      body,
      credentials: 'include',
      keepalive: true,
    }).catch(() => {
      /* best-effort: never surface a reporting failure */
    });
  } catch {
    /* never throw from the reporter */
  }
}
