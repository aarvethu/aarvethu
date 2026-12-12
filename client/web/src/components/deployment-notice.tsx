// deployment-notice.tsx — the login page telling a NON-production deployment
// what it is missing (user-directed 2026-12-08).
//
// Vercel scopes environment variables per environment ("Production", "Preview",
// "Development") and applies a change only to builds made afterwards. A Preview
// deployment whose OTP variables are set for Production alone therefore fails
// every login with the client's masked "Something went wrong on our side", which
// names nothing and looks identical to a mail-server fault. This banner reads
// /api/diag/otp (which answers 404 in production, so the live site is
// unaffected) and prints the exact variables that deployment lacks.
//
// It never sees a value: the route reports names only.

'use client';
import { useEffect, useState } from 'react';
import { C } from '@/lib/tokens';

type DeploymentReport = {
  vercel_env: string | null;
  commit: string | null;
  incomplete: boolean;
  missing: string[];
};

export function DeploymentNotice() {
  const [report, setReport] = useState<DeploymentReport | null>(null);

  useEffect(() => {
    let cancelled = false;
    // A signed-out public page must not care if this fails: a 404 (production),
    // a network error or an old build simply renders nothing.
    fetch('/api/diag/otp', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<DeploymentReport>) : null))
      .then((data) => {
        if (!cancelled && data && typeof data.incomplete === 'boolean') setReport(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!report || !report.incomplete) return null;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4">
      <div
        className="rounded-2xl border border-dashed px-3 py-2.5 text-xs leading-relaxed"
        style={{ borderColor: C.danger, color: C.body }}
        role="status"
      >
        <p className="font-semibold" style={{ color: C.danger }}>
          {report.vercel_env === 'preview' ? 'Preview deployment' : 'This deployment'}: login is
          missing configuration
        </p>
        <p className="mt-1">
          Missing on this deployment: <strong>{report.missing.join(', ')}</strong>. Set them for this
          environment in Vercel and redeploy — a variable added after a build does not reach that
          build.
        </p>
        {report.commit ? (
          <p className="mt-1" style={{ color: C.faint }}>
            commit {report.commit.slice(0, 7)} · env {report.vercel_env || 'local'}
          </p>
        ) : null}
      </div>
    </div>
  );
}
