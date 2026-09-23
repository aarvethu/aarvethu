/** Sandbox credit ledger. Server guide reviews remain DB rows in gateway mode. */
export const guideFixtures = {
  wallet: {balance: 500, txns: [] as Array<Record<string, unknown>>, holds: [] as Array<Record<string, unknown>>},
  guideRequests: [] as Array<Record<string, any>>,
  guideAccess: {} as Record<string, boolean>,
  guideReviews: [] as Array<Record<string, unknown>>,
  guides: [{user_id: 'guide-1', display_name: 'Ananya Rao', headline: 'Engineering admissions guide', rating_avg: 4.8, rating_count: 12, experience_years: 6, guidance_fee_default: 200, specialties: ['Engineering', 'Karnataka'], verified: true}],
};
