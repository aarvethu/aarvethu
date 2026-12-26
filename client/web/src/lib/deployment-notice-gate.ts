// deployment-notice-gate.ts — whether this build should call /api/diag/otp.
// The route answers 404 in production, so production builds skip the request
// (Vercel preview/development builds and local dev still probe it).
export function shouldProbeDeploymentNotice(
  nodeEnv: string | undefined,
  vercelEnv: string | undefined,
): boolean {
  return nodeEnv !== 'production' || (!!vercelEnv && vercelEnv !== 'production');
}
