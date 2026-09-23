export function profileCompletion(profile: {personal?: Record<string, unknown>; academic?: Record<string, unknown>; preferences?: Record<string, unknown>} | undefined): number {
  const fields = [profile?.personal?.state, profile?.personal?.district, profile?.personal?.city, profile?.academic?.twelfth, profile?.preferences?.course];
  return Math.round((fields.filter(Boolean).length / fields.length) * 100);
}
