// Shared copy + state labels for student lead consent
// (docs/flows/student/profile/grant-lead-consent.feature and
// revoke-lead-consent.feature). Pure module so the wording is unit-tested.

export type ConsentScope = {
  purpose: string;
  fields: string[];
  contact_channel: string;
  duration_days: number;
};

export type GuideConsent = {
  reference: string;
  guide_id: string;
  guide_name: string;
  granted: boolean;
  active: boolean;
  granted_at: string;
  expires_at: string | null;
  revoked_at: string | null;
};

export const CONSENT_COPY = {
  sectionLabel: 'Consent centre',
  grantHeading: 'Authorise specific assistance',
  reviewLine: 'Review recipient, purpose, fields, contact channel and duration and consent',
  sharingLabel: 'I consent to share my contact for this assistance',
  untickedHint: 'Your contact is not delivered or charged while sharing consent is unticked.',
  grantButton: 'Consent',
  savedPrefix: 'Permission saved · Reference',
  revokeHeading: 'Revoke future sharing',
  revokeButton: 'Revoke permission',
  confirmRevoke: 'Confirm revoke',
  cancel: 'Cancel',
  revokedNotice: 'New contact and assisted access stop and the request records revocation.',
  maskedNotice: 'The data stays masked.',
  noGuide: 'No guide is assigned yet, so there is no recipient to authorise.',
} as const;

export function consentStatusLabel(c: Pick<GuideConsent, 'active' | 'granted' | 'revoked_at'>): string {
  if (c.active) return 'Active';
  if (c.revoked_at || !c.granted) return 'Revoked';
  return 'Expired';
}

export function formatConsentDuration(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}
