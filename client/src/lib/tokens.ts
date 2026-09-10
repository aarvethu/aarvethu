 // tokens.ts — AARVETHU design system tokens (single source of truth).
 //
 // New color roles (supersede Phase 0 §0.10 — user-directed amendment, AGENTS.md §3.3):
 //   trust  #0052CC  — TopBar/header bg, links, focus rings, verified badges, DigiLocker/API Setu zone,
 //                     primary buttons that are not conversion CTAs
 //   action #FF6600  — ONLY high-value CTAs: "Apply Now", "Check Eligibility", "Top-Up Credits",
 //                     "Sponsor Profile", "Log in"
 //   growth #10B981  — success toasts, verified/synced states, placement/active-drive indicators
 //   bg     #F9FAFB  — page background (replaces #ECEFF4)
 //   surface #FFFFFF — cards
 //   ink    #0F172A  — primary text
 //   body   #475569  — secondary text
 //   muted  #94A3B8  — tertiary text
 //   border #E2E8F0  — borders
 //
 // Old names are kept as deprecated aliases pointing at the new values so the
 // mechanical migration compiles everywhere; they are retired once the refactor
 // is complete.
 export const T = {
   // New roles
   trust: '#0052CC',
   action: '#FF6600',
   growth: '#10B981',
   bg: '#F9FAFB',
   surface: '#FFFFFF',
   ink: '#0F172A',
   body: '#475569',
   muted: '#94A3B8',
   border: '#E2E8F0',
 
   // Deprecated aliases → new values (keep during migration)
   midnight: '#0052CC', // was #0A1F44 navy → trust
   copper: '#FF6600',   // was #C47A52 → action
   jade: '#10B981',     // was #3CA6A0 → growth
   sand: '#F9FAFB',     // was #ECEFF4 → bg (fixes input-vs-page split brain)
   charcoal: '#0F172A', // was #202027 → ink
 } as const;
 
 // Extended color roles (not part of the five-token theme).
 export const C = {
   // Slate text scale
   body: '#475569',
   muted: '#94A3B8',
   border: '#E2E8F0',
   bubble: '#F1F5F9',
   scrollbar: '#CBD5E1',
   // Absolute / status colors
   danger: '#E11D48',
   success: '#10B981',
   faint: '#94A3B8',
   footerdark: '#CBD5E1',
   navdark: '#CBD5E1',
   // C (extended): blue shell hairlines + active-pill ratios (HiCore ditto)
   shellHairline: 'rgba(0, 82, 204, 0.14)',    // light hairline dividers
   shellActiveSoft: 'rgba(0, 82, 204, 0.14)',  // active pill bg — HiCore .accent-soft ditto
   shellActiveBorder: 'rgba(0, 82, 204, 0.28)',// active pill border — HiCore 28% ditto
 } as const;

(End of file - total 57 lines)