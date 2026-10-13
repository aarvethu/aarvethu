// Fee & Charges Schedule — read mode. Thin wrapper around the shared LegalDocPage
// layout (§6.1ar). Data from GET /api/legal/terms?type=fee_schedule.
//
// Published because the Consumer Protection (E-Commerce) Rules 2020 expect a
// buyer to know what they are paying and to whom *before* payment. The Refund
// Policy already explained money coming back; nothing said what went out, or that
// the sandbox gateway moves no real money at all.
'use client';
import { LegalDocPage } from '@/components/legal-doc-page';

export default function FeesPage() {
  return <LegalDocPage docKey="fee_schedule" />;
}