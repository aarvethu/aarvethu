// use-partner-request.ts — public lightweight partner-interest capture for the
// /partner hub (user-directed 2026-10-13).
//
// POST /api/partner-requests stores one inbound request for the guide /
// learning / career tracks (the college track keeps the real registration
// flow). The route is unauthenticated, CSRF-exempt, strict/IP rate limited and
// carries a 4KB cap; the hidden honeypot returns a benign `created:false`.
// Only {id, created} ever returns — never PII.
'use client';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { PartnerTrack } from '@/lib/partner-track';

// The track vocabulary is owned by the pure lib (lib/partner-track.ts) so the
// hub's deep-link resolution and this intake payload can never drift.
export type { PartnerTrack };

export interface PartnerRequestInput {
  kind: PartnerTrack;
  name: string;
  email: string;
  phone?: string;
  org?: string;
  website?: string;
  message?: string;
  /** Hidden honeypot — must stay empty for humans. */
  trap?: string;
  /**
   * Proof-only mailbox verification token (purpose verify:partner-request)
   * minted by EmailOtpField; Go HMAC-verifies it before persisting.
   */
  emailVerificationToken?: string;
}

export interface PartnerRequestResult {
  id?: string;
  created: boolean;
}

export function usePartnerRequest() {
  return useMutation({
    mutationFn: (input: PartnerRequestInput) =>
      api<PartnerRequestResult>('/partner-requests', {
        method: 'POST',
        body: JSON.stringify({
          kind: input.kind,
          name: input.name.trim(),
          email: input.email.trim(),
          phone: (input.phone ?? '').trim(),
          org: (input.org ?? '').trim(),
          website: (input.website ?? '').trim(),
          message: (input.message ?? '').trim(),
          trap: input.trap ?? '',
          emailVerificationToken: input.emailVerificationToken || undefined,
        }),
      }),
  });
}