// partner-track.ts — the PURE track + deep-link rules for the public /partner
// hub (user-directed 2026-10-18).
//
// The standalone /guide-register page was consolidated into the guide tab of
// /partner, so the hub must now interpret a `?type=` deep link correctly on
// first paint, on back/forward, and on a server redirect from the retired URL.
// That interpretation is pure (a string in, a decision out), so it lives here
// and is unit-tested with `node --test` exactly like lib/search-policy.ts,
// lib/email.ts and lib/course-taxonomy.ts — deliberately free of imports so the
// Node type-stripping runner can execute it directly.

/** The four partner tracks, in display order. */
export type PartnerTrack = 'college' | 'guide' | 'learning' | 'career';

/** College registration is the historical default tab. */
export const DEFAULT_PARTNER_TRACK: PartnerTrack = 'college';

export const PARTNER_TRACKS: readonly PartnerTrack[] = [
  'college',
  'guide',
  'learning',
  'career',
];

/** isPartnerTrack narrows an arbitrary query value to a known track. */
export function isPartnerTrack(value: unknown): value is PartnerTrack {
  return typeof value === 'string' && (PARTNER_TRACKS as readonly string[]).includes(value);
}

/**
 * resolvePartnerTrack maps the raw `?type=` value to the active track. An
 * unknown or absent value falls back to the college tab, matching the previous
 * `useState(initial)` behaviour but usable from an effect on every param change.
 */
export function resolvePartnerTrack(raw: string | null | undefined): PartnerTrack {
  return isPartnerTrack(raw) ? raw : DEFAULT_PARTNER_TRACK;
}

/**
 * shouldAutoScrollToPartnerForm decides whether a landing should move the
 * viewport to #partner-form. A deep link (`?type=…`) or a post-registration
 * login-email handoff (`?loginEmail=…`) both express intent to reach the form,
 * so the hero must not bury it. Plain `/partner` keeps the hero at the top.
 */
export function shouldAutoScrollToPartnerForm(
  typeParam: string | null | undefined,
  loginEmailParam: string | null | undefined,
): boolean {
  if (isPartnerTrack(typeParam)) return true;
  return typeof loginEmailParam === 'string' && loginEmailParam.trim() !== '';
}
