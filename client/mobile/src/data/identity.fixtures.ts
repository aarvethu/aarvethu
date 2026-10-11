/** UI sandbox identity only. Browser/API identity remains DB-backed. */
export type MockUser = {id: string; name: string; mobile: string; email: string; role: 'student'; suspended: boolean; created_at: string; needs_mobile_verification?: boolean};
export const identityFixtures = {
  user: null as MockUser | null,
  expireOnce: false,
  profile: {profile: {user_id: 'student-1', personal: {state: 'Karnataka', city: 'Bengaluru'}, academic: {}, preferences: {}}, saved_colleges: ['college-1'], compare_list: ['college-1']},
};
