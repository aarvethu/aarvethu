// session-cookie.ts — client-side session-presence heuristic.
//
// The standalone demo keeps its demo sign-in role in localStorage instead of an
// httpOnly cookie, so a session "exists" when a demo role is stored.

export const DEMO_ROLE_KEY = 'aarvethu_demo_role';

export function hasSessionCookie(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const role = window.localStorage.getItem(DEMO_ROLE_KEY);
    return role === 'student' || role === 'guide' || role === 'support' || role === 'admin';
  } catch {
    return false;
  }
}
