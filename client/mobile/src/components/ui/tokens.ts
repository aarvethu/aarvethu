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
