// otp-mock.ts — dev-mock student mobile OTP (user-directed 2026-10-29).
//
// Mirrors the server's OTP_MOCK_ENABLED / OTP_DEV_CODE so the /verify-mobile
// sandbox works without a real SMS. NEXT_PUBLIC_* because the browser cannot
// read server env. When enabled the client posts {mobile, otp} to
// /auth/student/mobile/verify and the server validates the code; set
// NEXT_PUBLIC_OTP_MOCK_ENABLED=false to force the Firebase Phone Auth path.
// Absent defaults to enabled, matching the server default.
export const OTP_MOCK_ENABLED =
  (process.env.NEXT_PUBLIC_OTP_MOCK_ENABLED ?? 'true') === 'true';

export const OTP_DEV_CODE = process.env.NEXT_PUBLIC_OTP_DEV_CODE || '123456';
