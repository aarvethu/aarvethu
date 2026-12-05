// Guide Partner Agreement — read mode. Thin wrapper around the shared
// LegalDocPage layout (§6.1ar). Data from
// GET /api/legal/terms?type=guide_partner_agreement.
//
// Guides accept this agreement during onboarding from the guide portal, which
// reads the same current version. It is published here so the text a guide
// agrees to can be read without signing in, and so a new version ships through
// the Site Pages console rather than a server release.
'use client';
import { LegalDocPage } from '@/components/legal-doc-page';

export default function GuideAgreementPage() {
  return <LegalDocPage docKey="guide_partner_agreement" />;
}
