// profile-completion.ts — profileCompletion (mirror of web profileCompletionPct:
// 5 checks — dob, address, tenth, twelfth, preferred course — 20% each).
// Ported verbatim from client/web/src/lib/profile-completion.ts so the mobile
// "Profile Completeness" stat and the web dashboard resolve to the same number
// for the same profile.
export function profileCompletion(profile: {personal?: Record<string, unknown>; academic?: Record<string, unknown>; preferences?: Record<string, unknown>} | undefined): number {
  if (!profile) return 0;
  const checks = [
    !!profile.personal?.dob,
    !!profile.personal?.address,
    !!profile.academic?.tenth,
    !!profile.academic?.twelfth,
    !!profile.preferences?.course,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}