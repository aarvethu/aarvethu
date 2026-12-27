 // tokens.ts — AARVETHU design system tokens (single source of truth).
 //
 // New color roles (supersede Phase 0 §0.10 — user-directed amendment, AGENTS.md §3.3):
//   trust  #0052CC  — TopBar/header bg, links, focus rings, verified badges,
 //                     primary buttons that are not conversion CTAs
 //   action #FF6600  — ONLY high-value CTAs: "Apply Now", "Check Eligibility", "Top-Up Credits",
 //                     "Sponsor Profile", "Log in"
 //   growth #10B981  — success toasts, verified/synced states, placement/active-drive indicators
 //   bg     #FBF8F1  — page background (unified with CANVAS_BG)
 //   surface #FFFFFF — cards
 //   ink    #0F172A  — primary text
 //   body   #475569  — secondary text
 //   muted  #5C6579  — tertiary text
 //   border #E2E8F0  — borders
 //
 // Old names are kept as deprecated aliases pointing at the new values so the
 // mechanical migration compiles everywhere; they are retired once the refactor
 // is complete.
 export const T = {
   // New roles
   trust: '#0052CC',
   action: '#FF6600',
   actionInk: '#A63E00',
   growth: '#10B981',
   growthInk: '#047857',
   bg: '#FBF8F1',
   surface: '#FFFFFF',
   ink: '#0F172A',
   body: '#475569',
   muted: '#5C6579',
   border: '#E2E8F0',
 
   // Deprecated aliases → new values (keep during migration)
   midnight: '#0052CC', // was #0A1F44 navy → trust
   copper: '#FF6600',   // was #C47A52 → action
   jade: '#10B981',     // was #3CA6A0 → growth
   sand: '#FBF8F1',     // was #ECEFF4 → bg (fixes input-vs-page split brain)
   charcoal: '#0F172A', // was #202027 → ink
 } as const;
 
 // Hero background — royal-blue radial gradient + faint dot grid (§6.1b).
// Shared by the landing hero (page.tsx) AND the home-page pill header
// (top-bar.tsx) so the two blend seamlessly. Apply with
// backgroundSize: '100% 100%, 22px 22px' so the gradient stretches full-size
// and the dot grid tiles contiguously into the header band.
export const HERO_BG =
  'radial-gradient(120% 95% at 50% 0%, #2E4FD8 0%, #1D36BE 45%, #111C7E 100%), radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1.4px)';

// Standard page content container — single source of truth for horizontal
// padding so public + student pages stop drifting (home-page standard §6.1d).
// Widened 2026-10-04 (user request): public pages 1280px → 1536px.
export const PAGE_CONTAINER = 'max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6';

// Role-shell content container — wider than the public PAGE_CONTAINER so the
// logged-in console layouts (student/guide/college/admin/support) use more of the
// floating card width (§ user-directed widening of the post-login areas).
// Widened 2026-10-04: consoles 1600px → 1760px.
export const SHELL_CONTAINER = 'max-w-[1760px] mx-auto px-4 sm:px-5 lg:px-6';

// Unified Lumina content surface (user-directed deviation 2026-09-25): the
// floating content card is ONE color on every portal so inside-content never
// splits white-vs-gray. The shell region *behind* the card is the same neutral
// #FBF8F1 on every portal (SHELL_THEMES[theme].backdrop — Option B), so there
// is no white-behind-content seam.
export const CANVAS_BG = '#FBF8F1';

// Dark page footer (user-directed deviation 2026-10-10): every page that has a
// footer (all non-console, non-login routes — see §6.1ar) renders it near-black
// with light text, superseding the former white T.surface footer. The wordmark
// logo is a dark-navy raster, so it is rendered as a white silhouette via
// `filter: brightness(0) invert(1)`; it needs no separate asset.
export const FOOTER_BG = '#0A0A0A';
export const FOOTER_HAIRLINE = 'rgba(255, 255, 255, 0.12)';
export const FOOTER_CHIP = 'rgba(255, 255, 255, 0.08)';
export const FOOTER_HEADING = '#FFFFFF';

// iOS safe-area padding (env safe-area-inset). Applied to fixed chrome
// (mobile shell header, drawer) so notched devices stay clear of the UI.
export const SAFE_TOP = 'env(safe-area-inset-top)';
export const SAFE_BOTTOM = 'env(safe-area-inset-bottom)';

// Bottom tab-bar height (§6.1o). The student RoleShell pads its mobile content
// by this + SAFE_BOTTOM so the last row clears the fixed bar.
export const BOTTOM_NAV = '56px';

// Responsive horizontal-scroll surface (mobile-responsive plan §1): a bounded
// scroller that never widens the page. Use for comparison tables, tab strips,
// and card rails on phones.
export const SCROLL_X = 'aur-scroll-x';

// Responsive action-group (buttons stack full-width on phones, row on md+).
export const ACTION_GROUP = 'aur-action-group';

// Extended color roles (not part of the five-token theme).
 export const C = {
   // Slate text scale
   body: '#475569',
   muted: '#5C6579',
   border: '#E2E8F0',
   bubble: '#F1F5F9',
   scrollbar: '#CBD5E1',
  // Absolute / status colors
  danger: '#E11D48',
  // Text-safe danger on the navy sidebar (#0B1F4B): 5.95:1 (danger is 3.41:1).
  dangerText: '#FB7185',
  // Text-safe danger on light surfaces (mobile drawer card): 6.29:1 on white.
  dangerInk: '#BE123C',
  success: '#10B981',
  faint: '#5C6579',
  footerdark: '#CBD5E1',
  navdark: '#CBD5E1',
} as const;

// ─── Role-shell themes (role-shell.tsx / nav-config.ts) ─────────────────────
// Two shells: student (trust blue) and the four consoles — guide, college,
// admin and support — which share the navy dark-sidebar chrome (user-directed
// 2026-09-30; supersedes the former per-role green/college-orange/violet). Fields:
//   primary    — sidebar identity color (logo gradient, active nav icon)
//   activeText — active nav label color (kept for contrast on soft bg)
//   soft       — active pill background (14% of primary)
//   border     — active pill border (28% of primary)
//   backdrop   — continuous app background behind the shell (sidebar shows it
//                through — zero seam)
//   hairline   — sidebar hairline dividers
export type ShellTheme = 'blue' | 'navy';

export interface ShellThemeColors {
  primary: string;
  activeText: string;
  soft: string;
  backdrop: string;
  border: string;
  hairline: string;
  // Optional dark-sidebar chrome (college enterprise rebrand, 2026-09-24).
  // When present, RoleShell paints a solid dark sidebar with light text.
  sidebarBg?: string;
  sidebarText?: string;
  sidebarMuted?: string;
  sidebarHairline?: string;
}

export const SHELL_THEMES: Record<ShellTheme, ShellThemeColors> = {
  blue: {
    primary: '#0052CC',
    activeText: '#0052CC',
    soft: 'rgba(0, 82, 204, 0.14)',
    backdrop: CANVAS_BG,
    border: 'rgba(0, 82, 204, 0.28)',
    hairline: 'rgba(0, 82, 204, 0.14)',
  },
  navy: {
    // College enterprise rebrand (user-directed deviation 2026-09-24):
    // solid dark-blue sidebar, white text. Backdrop is the unified neutral
    // content surface (Option B, user-directed 2026-09-25) — the sidebar keeps
    // its portal color but the region behind/beside the content card is
    // #FBF8F1 on every portal, so there is no white-behind-content seam.
    primary: '#0B1F4B',
    activeText: '#FFFFFF',
    soft: 'rgba(255, 255, 255, 0.14)',
    backdrop: CANVAS_BG,
    border: 'rgba(255, 255, 255, 0.28)',
    hairline: 'rgba(255, 255, 255, 0.14)',
    sidebarBg: '#0B1F4B',
    sidebarText: '#FFFFFF',
    sidebarMuted: 'rgba(255, 255, 255, 0.66)',
    sidebarHairline: 'rgba(255, 255, 255, 0.14)',
  },
} as const;


// ─── Craft scale (user-directed 2026-10): the five visual rules as code ──────
// The values live as CSS vars in globals.css (`--aur-r-*`, `--aur-s-*`,
// `--aur-elev-*`); these constants are the JS mirror so a component can read
// the same number the stylesheet uses and the two can never drift.

// Radius — OUTER edges only (rule 1, concentric). An inner element never names
// a `rounded-*` by eye: it calls innerRadius(outer, padding).
export const R = {
  outer: 32, // page-level / floating content card
  panel: 16, // dialog, section card, inset panel
  tile: 12, // icon box, button, input, chip
  thumb: 8, // list thumbnail
  skeleton: 6, // skeleton
  pill: 9999, // badge, pill, progress
} as const;

/** innerRadius — the concentric rule: inner = outer − padding, floored at 0. */
export const innerRadius = (outer: number, padding: number): number =>
  Math.max(0, outer - padding);

// Space — the 4-point ladder (rule 2). A shared primitive pads by a step,
// never by a half-step (10/14/18px).
export const S = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

// Depth — ambient + contact + edge highlight (rule 3). ELEV[n] is the CSS
// utility class, so light and dark recipes stay in globals.css, not here.
export const ELEV = {
  1: 'aur-elev-1', // card at rest
  2: 'aur-elev-2', // card raised / hovered
  3: 'aur-elev-3', // dropdown, popover, sticky bar
  4: 'aur-elev-4', // modal, drawer, toast
} as const;

// Motion — the spring and durations every primitive shares (rules 12/13).
export const MOTION = {
  press: 120,
  fast: 180,
  base: 320,
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  ease: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
} as const;
