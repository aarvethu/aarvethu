// use-partner-applications.ts — public Wave 2 partner-application mutations
// (migration 145; flows PUB-APPLY-*, PUB-REQ-CORRECT, PUB-REQ-ACTIVATE).
//
// POST /api/partner-applications (full track application), POST
// /api/partner-applications/resubmit (correction link) and POST
// /api/partner-invites/redeem (approved setup invitation) are unauthenticated,
// CSRF-exempt and strict/IP rate limited, like /api/partner-requests.
'use client';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import {
  PARTNER_DECLARATIONS,
  type PartnerApplicationKind,
} from '@/lib/partner-onboarding';

export interface PartnerApplicationInput {
  kind: PartnerApplicationKind;
  name: string;
  email: string;
  phone: string;
  org?: string;
  website?: string;
  payload: Record<string, unknown>;
  emailVerificationToken: string;
}

export interface PartnerApplicationResult {
  application: {
    application_id: string;
    request_id?: string;
    revision: number;
    status?: string;
  };
  message: string;
}

export interface PartnerResubmitInput {
  applicationId: string;
  token: string;
  email: string;
  kind: PartnerApplicationKind;
  payload: Record<string, unknown>;
  emailVerificationToken: string;
}

export interface PartnerRedeemInput {
  token: string;
  email: string;
  role: 'guide' | 'college' | 'learning' | 'career';
  emailVerificationToken: string;
}

export interface PartnerRedeemResult {
  activation: {
    request_id: string;
    role: string;
    email: string;
  };
  message: string;
}

export function usePartnerApplication() {
  return useMutation({
    mutationFn: (input: PartnerApplicationInput) =>
      api<PartnerApplicationResult>('/partner-applications', {
        method: 'POST',
        body: JSON.stringify({
          kind: input.kind,
          name: input.name.trim(),
          email: input.email.trim(),
          phone: input.phone.trim(),
          org: (input.org ?? '').trim(),
          website: (input.website ?? '').trim(),
          payload: input.payload,
          declaration_version: PARTNER_DECLARATIONS[input.kind].version,
          declaration_text: PARTNER_DECLARATIONS[input.kind].text,
          declaration_accepted: true,
          emailVerificationToken: input.emailVerificationToken,
        }),
      }),
  });
}

export function usePartnerResubmit() {
  return useMutation({
    mutationFn: (input: PartnerResubmitInput) =>
      api<PartnerApplicationResult>('/partner-applications/resubmit', {
        method: 'POST',
        body: JSON.stringify({
          application_id: input.applicationId,
          token: input.token,
          email: input.email.trim(),
          payload: input.payload,
          declaration_version: PARTNER_DECLARATIONS[input.kind].version,
          declaration_text: PARTNER_DECLARATIONS[input.kind].text,
          declaration_accepted: true,
          emailVerificationToken: input.emailVerificationToken,
        }),
      }),
  });
}

export function usePartnerInviteRedeem() {
  return useMutation({
    mutationFn: (input: PartnerRedeemInput) =>
      api<PartnerRedeemResult>('/partner-invites/redeem', {
        method: 'POST',
        body: JSON.stringify({
          token: input.token.trim(),
          email: input.email.trim(),
          role: input.role,
          emailVerificationToken: input.emailVerificationToken,
        }),
      }),
  });
}
