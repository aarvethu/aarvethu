// Service Levels & Timelines — read mode. Thin wrapper around the shared
// LegalDocPage layout (§6.1ar). Data from
// GET /api/legal/terms?type=service_levels.
//
// The `app.sla` field has always existed on a college's review record inside the
// console, but nothing was ever committed to publicly — so a student could not
// know what to expect from a college review or from our support, and could not
// hold us to it. These are those commitments, published.
'use client';
import { LegalDocPage } from '@/components/legal-doc-page';

export default function SupportSlaPage() {
  return <LegalDocPage docKey="service_levels" />;
}