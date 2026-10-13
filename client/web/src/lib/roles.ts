// roles.ts — single source of truth for role → home route and display label.
//
// Used by the login surfaces (public /login, the Google student component and
// the isolated staff portals) to route a post-credential ROLE_MISMATCH to the
// correct portal, and by the role gates. Keeping one map prevents the three
// former copies (login/page.tsx, need-login.tsx) from drifting.

export const roleHome: Record<string, string> = {
  student: '/dashboard',
  guide: '/guide/dashboard',
  college: '/college/dashboard',
  admin: '/admin/dashboard',
  support: '/support/dashboard',
};

// User-facing names, matching nav-config.ts roleLabel.
const ROLE_LABELS: Record<string, string> = {
  student: 'Student',
  guide: 'Student Guide',
  college: 'College Partner',
  admin: 'Super Admin',
  support: 'Support / Admin',
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] || role;
}