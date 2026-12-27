// Refund Policy — read mode. Thin wrapper around the shared LegalDocPage layout
// (home-page standard §6.1d): version meta + Skeleton/EmptyState +
// cross-link to Terms. Data from GET /api/legal/terms?type=refund_policy.
'use client';
import { LegalDocPage } from '@/components/legal-doc-page';

export default function RefundPolicyPage() {
  return <LegalDocPage docKey="refund_policy" />;
}
