/** Process-memory admission drafts, payments, and append-only timeline events. */
export const admissionsFixtures = {
  applications: [] as Array<Record<string, any>>,
  payments: [] as Array<Record<string, any>>,
  timelines: {} as Record<string, Array<Record<string, string>>>,
  refunds: [] as Array<Record<string, unknown>>,
  drafts: [] as Array<Record<string, unknown>>,
  importantDates: [{id: 'date-1', title: 'B.Tech application deadline', category: 'Admissions', due_date: '2026-10-15'}],
};
