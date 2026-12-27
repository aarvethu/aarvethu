// use-landing-guide-request.ts — anonymous "Ask a Guide" landing capture.
//
// POST /api/landing/guide-request creates (or returns the existing) unbound
// guidance request for a mobile and announces it as an open marketplace lead.
// `created: false` means the visitor already has an open request — that is an
// idempotent outcome, not an error. No PII is echoed back.
'use client';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface LandingGuideRequestInput {
  name: string;
  mobile: string;
  email: string;
  message?: string;
  /** Hidden honeypot — must stay empty for real users. */
  website?: string;
  /** Short-lived proof that the email was verified inline (server-enforced). */
  emailVerificationToken?: string;
}

export interface LandingGuideRequestResult {
  request_id: string;
  created: boolean;
}

export function useLandingGuideRequest() {
  return useMutation({
    mutationFn: (input: LandingGuideRequestInput) =>
      api<LandingGuideRequestResult>('/landing/guide-request', {
        method: 'POST',
        body: JSON.stringify({
          name: input.name.trim(),
          mobile: input.mobile.trim(),
          email: input.email.trim(),
          message: (input.message ?? '').trim(),
          college_id: '',
          website: input.website ?? '',
          emailVerificationToken: input.emailVerificationToken ?? '',
        }),
      }),
  });
}
