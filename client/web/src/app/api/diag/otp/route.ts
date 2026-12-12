// GET /api/diag/otp — what THIS deployment can see (user-directed 2026-12-08).
//
// Why: Vercel scopes env vars per environment (Production / Preview),
// and applies a change only to builds made afterwards. A Preview deployment
// with the OTP vars set for Production alone then fails both login surfaces
// with a masked 5xx ("Something went wrong on our side") that names nothing.
// This route makes the deployment state readable instead of guessable.
//
// Access:
//   • signed    — `?ts=<unix>&sig=<hmac_sha256(OTP_EMAIL_SECRET, "otp-diag:"+ts)>`
//                 (±5 min) returns the full report, including the SMTP host and
//                 the bridge host. Nothing secret is ever returned.
//   • unsigned  — only on a non-production deployment (Vercel Preview /
//                 Development, or a local `next dev`), reduced to the variable
//                 NAMES this deployment is missing. This is what the /login
//                 banner reads.
//   • anything else — 404, so the route adds no public surface to the live site.
//
// Traceability: docs/DEPLOYMENT.md §"5xx triage", docs/server-architecture.md §5.24.

import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { getConfig } from '@/lib/otp/config';
import { envReport } from '@/lib/otp/env-report';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// MAX_SKEW_SECONDS bounds replay of a signed diagnostic URL.
const MAX_SKEW_SECONDS = 300;

// signatureValid recomputes the HMAC over `otp-diag:<ts>` with the shared
// bridge secret. Constant-time compare; a malformed hex value is a mismatch.
function signatureValid(secret: string, ts: string, sig: string): boolean {
  const expected = createHmac('sha256', secret).update(`otp-diag:${ts}`).digest('hex');
  if (sig.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

function freshTimestamp(ts: string): boolean {
  const seconds = Number.parseInt(ts, 10);
  if (!Number.isFinite(seconds)) return false;
  return Math.abs(Math.floor(Date.now() / 1000) - seconds) <= MAX_SKEW_SECONDS;
}

// isNonProduction reports whether an unsigned self-report is allowed here: a
// Vercel Preview or Development deployment, or a local `next dev`. Everything
// else — including a self-hosted `next start`, where VERCEL_ENV is empty — is
// treated as production.
function isNonProduction(): boolean {
  const vercelEnv = process.env.VERCEL_ENV || '';
  if (vercelEnv === 'preview' || vercelEnv === 'development') return true;
  return vercelEnv === '' && process.env.NODE_ENV !== 'production';
}

export async function GET(request: Request): Promise<NextResponse> {
  const cfg = getConfig();
  const params = new URL(request.url).searchParams;
  const ts = params.get('ts') || '';
  const sig = params.get('sig') || '';

  if (cfg.secret && freshTimestamp(ts) && signatureValid(cfg.secret, ts, sig)) {
    // Signed: the full, secret-free report.
    return NextResponse.json(envReport());
  }

  // Unsigned reads exist only so a NON-production deployment can explain
  // itself. Production — and any self-hosted production build, where Vercel
  // injects no VERCEL_ENV — answers 404 exactly as before this route existed.
  if (!isNonProduction()) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }

  const report = envReport();
  return NextResponse.json({
    vercel_env: report.vercel_env,
    commit: report.commit,
    incomplete: report.incomplete,
    missing: report.missing,
  });
}
