// bridge-errors.ts — classification for a failed Vercel → Go bridge call
// (user-directed 2026-12-08).
//
// Kept dependency-free so it is unit-testable with `node --test` (the rest of
// lib/otp uses bundler-resolved extensionless imports and cannot be imported by
// Node directly). bridge.ts is the only consumer.

// BridgeErrorCode is the machine-readable failure class. BRIDGE_SECRET_MISSING
// and the transport codes are Vercel-side; GO_BRIDGE_<status> is the Go answer.
export type BridgeErrorCode =
  | 'BRIDGE_SECRET_MISSING'
  | 'BRIDGE_TIMEOUT'
  | 'BRIDGE_TLS'
  | 'BRIDGE_UNREACHABLE';

// Codes that mean "the host or route does not answer at all".
const UNREACHABLE_CODES = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
]);

// classifyBridgeError maps a thrown fetch error (or a timeout) to a stable code,
// so a broken session hop reports BRIDGE_TIMEOUT / BRIDGE_TLS /
// BRIDGE_UNREACHABLE instead of dissolving into one masked 502.
export function classifyBridgeError(err: unknown, timedOut: boolean): BridgeErrorCode {
  if (timedOut) return 'BRIDGE_TIMEOUT';
  const cause = (err as { cause?: { code?: unknown; message?: unknown } } | null)?.cause;
  const rawCode = cause?.code ?? (err as { code?: unknown } | null)?.code;
  const code = typeof rawCode === 'string' ? rawCode : '';
  if (UNREACHABLE_CODES.has(code)) return 'BRIDGE_UNREACHABLE';
  const message = [cause?.message, err instanceof Error ? err.message : '']
    .filter((part): part is string => typeof part === 'string')
    .join(' ')
    .toLowerCase();
  if (/certificate|self.signed|tls|ssl|altname/.test(message)) return 'BRIDGE_TLS';
  return 'BRIDGE_UNREACHABLE';
}
