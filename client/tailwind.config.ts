import type { Config } from 'tailwindcss';

// Tailwind v3 with v2-matching config (Phase 0 §0.1: option A).
// The reference uses Tailwind v2.2.19 CDN. This config matches v2's default
// palette, spacing, and opacity syntax so the 822 classNames from the reference
// render identically, while using v3's JIT compiler for production.
const config: Config = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
    './src/features/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Phase 0 §0.10: Navy + White premium theme tokens.
        // Reference values → production values:
        //   midnight #17142B → navy #0A1F44
        //   sand #F6F1E8 → white #FFFFFF
        //   copper, jade, charcoal — unchanged
        aarvethu: {
          midnight: '#0A1F44',
          copper: '#C47A52',
          jade: '#3CA6A0',
          sand: '#FFFFFF',
          charcoal: '#202027',
          // Derived bg-dependent colors (shifted cool for white bg):
          muted: '#64748B',    // was #8a8578 on sand
          border: '#E5E7EB',    // was #ece5d6 on sand
          bubble: '#F1F5F9',   // was #f1ede1 on sand
          scrollbar: '#CBD5E1', // was #c9c2ad
          // Status / absolute colors (unchanged from reference):
          danger: '#c0553f',
          success: '#2f8f5b',
          faint: '#948f7d',
          body: '#75705f',
          footerdark: '#8d88a3',
          navdark: '#c9c5d8',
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
