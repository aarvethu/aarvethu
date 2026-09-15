import type { Config } from 'tailwindcss';

// tailwind.config.ts — mirrors client/src/lib/tokens.ts (single source of truth).
// New color roles (user-directed amendment, supersedes Phase 0 §0.10):
//   trust #0052CC · action #FF6600 · growth #10B981 · bg #F9FAFB · surface #FFFFFF
//   ink #0F172A · body #475569 · muted #94A3B8 · border #E2E8F0
// Old names (midnight/copper/jade/sand/charcoal) are kept as deprecated
// aliases pointing at the new values so any surviving class compiles to the
// same color as the inline-style tokens. The codebase uses inline T./C. tokens;
// this palette exists so Tailwind classes can never diverge from them again.
const config: Config = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
    './src/features/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        aarvethu: {
          // New roles (must match tokens.ts T)
          trust: '#0052CC',
          action: '#FF6600',
          growth: '#10B981',
          bg: '#F9FAFB',
          surface: '#FFFFFF',
          ink: '#0F172A',
          body: '#475569',
          muted: '#94A3B8',
          border: '#E2E8F0',
          // Deprecated aliases → new values (retired with tokens.ts aliases)
          midnight: '#0052CC', // was #0A1F44 → trust
          copper: '#FF6600',   // was #C47A52 → action
          jade: '#10B981',    // was #3CA6A0 → growth
          sand: '#F9FAFB',    // was #FFFFFF → bg
          charcoal: '#0F172A', // was #202027 → ink
          // Extended roles (must match tokens.ts C)
          bubble: '#F1F5F9',
          scrollbar: '#CBD5E1',
          danger: '#E11D48',
          success: '#10B981',
          faint: '#94A3B8',
        },
      },
      fontFamily: {
        // Phase 0 §0.2: system-ui only, no Inter import.
        sans: ['system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
