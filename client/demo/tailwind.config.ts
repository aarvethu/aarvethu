import type { Config } from 'tailwindcss';

// tailwind.config.ts — mirrors client/src/lib/tokens.ts (single source of truth).
// New color roles (user-directed amendment, supersedes Phase 0 §0.10):
//   trust #0052CC · action #FF6600 · growth #10B981 · bg #FBF8F1 · surface #FFFFFF
//   ink #0F172A · body #475569 · muted #94A3B8 · border #E2E8F0
// Old names (midnight/copper/jade/sand/charcoal) are kept as deprecated
// aliases pointing at the new values so any surviving class compiles to the
// same color as the inline-style tokens. The codebase uses inline T./C. tokens;
// this palette exists so Tailwind classes can never diverge from them again.
const config: Config = {
  darkMode: 'class',
  content: [
    './src/app/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
    './src/features/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Editorial marketing palette (cream canvas). Blue = trust, orange = the one
        // conversion action, mint = verified/safe, butter/peach/sky = soft highlight tiles.
        ed: {
          cream: '#FBF8F1',
          sand: '#F3ECDD',
          paper: '#FFFFFF',
          ink: '#0F1B3D',
          body: '#4A5470',
          soft: '#7A8299',
          // Checked 5.4:1 on cream / 5.8:1 on white — the small-label grey the
          // catalogue surfaces use. `soft` is decorative only.
          muted: '#5C6579',
          line: '#E7DFCF',
          blue: '#0052CC',
          'blue-deep': '#0A2A6B',
          orange: '#FF6600',
          'orange-deep': '#E05500',
          // Accessible orange text/icon colour on cream, peach and white (5.1:1 on peach).
          'orange-ink': '#A63E00',
          mint: '#D3F1E3',
          'mint-ink': '#0A5C3D',
          butter: '#FFEDB0',
          peach: '#FFE2CF',
          sky: '#DDE8FF',
        },
        aarvethu: {
          // New roles (must match tokens.ts T)
          trust: '#0052CC',
          action: '#FF6600',
          growth: '#10B981',
          bg: '#FBF8F1',
          surface: '#FFFFFF',
          ink: '#0F172A',
          body: '#475569',
          muted: '#94A3B8',
          border: '#E2E8F0',
          // Deprecated aliases → new values (retired with tokens.ts aliases)
          midnight: '#0052CC', // was #0A1F44 → trust
          copper: '#FF6600',   // was #C47A52 → action
          jade: '#10B981',    // was #3CA6A0 → growth
          sand: '#FBF8F1',    // was #FFFFFF → bg
          charcoal: '#0F172A', // was #202027 → ink
          // Extended roles (must match tokens.ts C)
          bubble: '#F1F5F9',
          scrollbar: '#CBD5E1',
          danger: '#E11D48',
          success: '#10B981',
          faint: '#94A3B8',
        },
        // Lumina Learning student-content palette. These resolve to scoped
        // HSL channels in globals.css so the four-role shell and public pages
        // keep the reference AARVETHU palette above.
        lumina: {
          background: 'hsl(var(--lumina-background) / <alpha-value>)',
          foreground: 'hsl(var(--lumina-foreground) / <alpha-value>)',
          card: 'hsl(var(--lumina-card) / <alpha-value>)',
          muted: 'hsl(var(--lumina-muted) / <alpha-value>)',
          'muted-foreground': 'hsl(var(--lumina-muted-foreground) / <alpha-value>)',
          border: 'hsl(var(--lumina-border) / <alpha-value>)',
          primary: 'hsl(var(--lumina-primary) / <alpha-value>)',
          secondary: 'hsl(var(--lumina-secondary) / <alpha-value>)',
          success: 'hsl(var(--lumina-success) / <alpha-value>)',
          warning: 'hsl(var(--lumina-warning) / <alpha-value>)',
          info: 'hsl(var(--lumina-info) / <alpha-value>)',
          destructive: 'hsl(var(--lumina-destructive) / <alpha-value>)',
        },
        // Growth tier matrix (user-directed 2026-09-27). Values resolve to the
        // --growth-tier-* tokens in globals.css so no page code names a hex.
        growthTier: {
          basic: 'var(--growth-tier-basic)',
          standard: 'var(--growth-tier-standard)',
          advanced: 'var(--growth-tier-advanced)',
          premium: 'var(--growth-tier-premium)',
          active: 'var(--growth-tier-active)',
        },
      },
      fontFamily: {
        // Platform-wide Inter (next/font self-hosted, user-directed deviation
        // 2026-09-24, supersedes the system-ui-only rule). system-ui remains
        // the fallback while the webfont loads.
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', '"Bricolage Grotesque"', 'var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      screens: {
        '2k': '1920px',
        qhd: '2560px',
        '4k': '3840px',
      },
    },
  },
  plugins: [],
};

export default config;
