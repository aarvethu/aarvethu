// session-cookie.ts — client-side session-presence heuristic.
//
// The browser cannot read the httpOnly aarvethu_at / aarvethu_rt auth cookies,
// but the readable aarvethu_csrf cookie is issued on every session bootstrap
// (login/register/otp-verify) and re-issued on refresh. Its presence is a cheap
// signal that a session MAY exist, used to avoid pointless anonymous /auth/me
// probes and to let student/college reads start beside session restoration.
//
// This is only a heuristic. The server remains authoritative: an expired or
// revoked session is still rejected by /auth/me and /auth/refresh. This helper
// must never attempt to read the httpOnly auth cookies.

export function hasSessionCookie(): boolean {
  return (
    typeof document !== 'undefined' &&
    /(?:^|;\s*)aarvethu_csrf=/.test(document.cookie)
  );
}
