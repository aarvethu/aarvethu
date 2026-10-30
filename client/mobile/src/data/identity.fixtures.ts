/** UI sandbox identity only. Browser/API identity remains DB-backed. */
export type MockUser = {id: string; name: string; mobile: string; email: string; role: 'student'; suspended: boolean; created_at: string; needs_mobile_verification?: boolean};
/** Mirrors the server KYC document DTO (student/kyc_model.go). */
export type MockKYCDocument = {id: string; document_type: string; file_name: string; content_type: string; file_size: number; is_current: boolean; is_verified: boolean; created_at: string; url?: string};
export const identityFixtures = {
  user: null as MockUser | null,
  expireOnce: false,
  profile: {profile: {user_id: 'student-1', personal: {state: 'Karnataka', city: 'Bengaluru'}, academic: {}, preferences: {}}, saved_colleges: ['college-1'], compare_list: ['college-1']},
  kyc: [
    {id: 'kyc-1', document_type: 'aadhaar', file_name: 'aadhaar.pdf', content_type: 'application/pdf', file_size: 12345, is_current: true, is_verified: false, created_at: '2026-10-01T00:00:00Z', url: 'https://mock.local/doc.pdf'},
  ] as MockKYCDocument[],
};
