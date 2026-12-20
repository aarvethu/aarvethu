/** Web token parity: client/web/src/lib/tokens.ts. No page-local colors. */
export const T = {trust: '#0052CC', action: '#FF6600', growth: '#10B981', bg: '#F9FAFB', surface: '#FFFFFF', ink: '#0F172A', body: '#475569', muted: '#94A3B8', border: '#E2E8F0'} as const;
/** RN color equivalents of the light --lumina-* HSL channels in web globals.css. */
export const L = {background: 'hsl(0, 0%, 97%)', foreground: 'hsl(220, 9%, 13%)', card: 'hsl(0, 0%, 100%)', muted: 'hsl(220, 14%, 93%)', mutedForeground: 'hsl(220, 6%, 38%)', border: 'hsl(220, 13%, 85%)', primary: 'hsl(160, 84%, 39%)', success: 'hsl(142, 76%, 36%)', warning: 'hsl(47, 96%, 53%)', info: 'hsl(199, 89%, 48%)', destructive: 'hsl(0, 84.2%, 60.2%)'} as const;
export const SHELL_BLUE = {primary: T.trust, soft: 'rgba(0, 82, 204, 0.08)', backdrop: '#F3F8FF'} as const;
/** Student login canvas — the login illustration's own flat background
 * (assets/login-illustration.jpg, sampled #F9F5E9), so the image blends into the
 * page with no visible seam. Used only by the mobile login screen. */
export const AUTH_CANVAS = '#F9F5E9';
/** Official Google sign-in button colors (Google branding). Provider marks are
 * exempt from the app palette (§0.1); the coloured G lives in assets/google-g.png. */
export const GOOGLE_BRAND = {border: '#DADCE0', text: '#3C4043'} as const;
export const BOTTOM_NAV = 56;


/** Craft scale — parity with the web craft layer (R / S / ELEV / MOTION in
 * client/web/src/lib/tokens.ts). Radii are OUTER edges only (rule 1): an inner
 * element subtracts its container's padding, it never guesses. */
export const R = {outer: 32, panel: 16, tile: 12, thumb: 8, skeleton: 6, pill: 9999} as const;
/** innerRadius — the concentric rule: inner = outer − padding, floored at 0. */
export const innerRadius = (outer: number, padding: number) => Math.max(0, outer - padding);
/** Space — the 4-point ladder (rule 2). No half-steps (10/14/18px) in a shared
 * primitive. */
export const S = {1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48} as const;
/** Depth — ambient + contact (rule 3). RN can compose only one shadow layer per
 * view, so these two are the pair a card uses; the edge highlight is the 1px
 * border ELEV includes via `borderColor`. */
export const ELEV = {
  1: {shadowColor: '#0F172A', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: {width: 0, height: 2}, elevation: 1},
  2: {shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: {width: 0, height: 6}, elevation: 3},
  3: {shadowColor: '#0F172A', shadowOpacity: 0.1, shadowRadius: 20, shadowOffset: {width: 0, height: 10}, elevation: 6},
  4: {shadowColor: '#0F172A', shadowOpacity: 0.12, shadowRadius: 28, shadowOffset: {width: 0, height: 14}, elevation: 10},
} as const;
/** Rule 12 · interruptible timing: Reanimated spring config (the plugin is
 * already wired in babel.config.js, so this needs no new dependency). */
export const SPRING = {damping: 26, stiffness: 320, mass: 0.9} as const;
