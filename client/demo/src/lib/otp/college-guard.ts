// college-guard.ts — server-only grandfather lookup for the institutional-email
// policy on the login OTP routes (user-directed 2026-10-16).
//
// The policy blocks a free-mail address for a college identity, BUT an existing
// free-mail college must keep working (no lockout). Only the Go identity service
// knows whether the address is registered, so this calls the existing public
// `/auth/email/check` probe and reports:
//
//   true  → registered (grandfather; allow the OTP)
//   false → known-unregistered (policy block)
//   null  → probe could not be completed (fail-open; the Go mint is still the
//           authoritative gate, so an unknown address is rejected there)
//
// The probe is deliberately cheap and cached by the caller's request scope; it
// is only ever called for a college free-mail address.

import { getConfig } from './config';

export async function isRegisteredCollegeEmail(email: string): Promise<boolean | null> {
  const cfg = getConfig();
  try {
    const res = await fetch(`${cfg.bridgeUrl.replace(/\/$/, '')}/auth/email/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role: 'college' }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { registered?: boolean };
    return data.registered === true;
  } catch {
    return null;
  }
}