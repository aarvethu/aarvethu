// Privacy Notice — read mode. Thin wrapper around the shared LegalDocPage layout
// (§6.1ar): version meta + Skeleton/EmptyState + the document index.
// Data from GET /api/legal/terms?type=privacy.
//
// This route supersedes the 2026-10-13 "option A" arrangement, where the DPDP
// notice lived only as a `## Privacy Notice` section inside the Terms row and was
// reached at /terms#privacy-notice. An anchor inside another document has no URL
// of its own, no sitemap entry, and nothing to cite on a consent checkbox — the
// notice is now independently versioned, indexed and linkable.
'use client';
import { LegalDocPage } from '@/components/legal-doc-page';

export default function PrivacyPage() {
  return <LegalDocPage docKey="privacy" />;
}