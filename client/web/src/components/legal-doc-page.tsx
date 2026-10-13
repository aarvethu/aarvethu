// legal-doc-page.tsx — the shared layout for every published legal document:
// Terms & Conditions, Refund Policy, Privacy Notice, Fee & Charges Schedule and
// Service Levels. Assembled from the public block library (§6.1ar): the shared
// PageHero header (Legal eyebrow + version/effective meta), a StudentCard body,
// and a "Related documents" cross-link card. One layout for every doc guarantees
// identical polish: Skeleton shimmer while loading, EmptyState with retry on
// error, and the same document index under every one of them.
//
// Why five documents and not three (user-directed 2026-10-13): each answers a
// different statutory duty and each needs to be independently linkable,
// versioned, and indexable. A DPDP notice hidden as a heading inside the Terms
// row has no URL to cite on a consent checkbox, no sitemap entry, and no stable
// anchor a complaint can point at. 081 added the three enum labels; this
// component, the /privacy + /fees + /support-sla routes and the footer/sitemap
// wiring are the other half of that change.
import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { EmptyState, Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { useLegalDoc, type LegalDocType } from '@/hooks/use-legal-doc';
import { ApiError } from '@/lib/api-client';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

interface DocMeta {
  title: string;
  /** One line under the H1 — what this document is, not a restatement of the H1. */
  lead: string;
}

// DOC_META is also the index order of the "Related documents" card below, so the
// list reads in the order a reader meets them: what the agreement is, what it
// costs, how long things take, what happens to your money, and how we treat
// your data.
const DOC_ORDER: LegalDocType[] = [
  'terms',
  'fee_schedule',
  'service_levels',
  'refund_policy',
  'privacy',
];

const DOC_META: Record<LegalDocType, DocMeta> = {
  terms: {
    title: 'Terms & Conditions',
    lead: 'The agreement that governs your use of AARVETHU — what the platform does, what you and a college each owe, and where liability sits.',
  },
  refund_policy: {
    title: 'Refund Policy',
    lead: 'What you get back if an application does not go ahead, how much of each fee is refundable, and how long a refund takes.',
  },
  privacy: {
    title: 'Privacy Notice',
    lead: 'What personal data we collect, why we collect it, who we share it with, how long we keep it, and the rights you have over it under the Digital Personal Data Protection Act, 2023.',
  },
  fee_schedule: {
    title: 'Fee & Charges Schedule',
    lead: 'What you pay, who you pay it to, when AARVETHU Credits apply, and the refund window for each fee — published before you pay, not after.',
  },
  service_levels: {
    title: 'Service Levels & Timelines',
    lead: 'The timelines we work to for college review, our own support response, refunds and appeals — so you know what to expect and what to hold us to.',
  },
};

// slugify turns a rendered heading into a stable HTML anchor id, so a
// cross-link into a section of a DB-managed document resolves against content the
// admin console can edit (the anchors survive an edit to the body text).
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const LegalDocPage: React.FC<{ docKey: LegalDocType }> = ({ docKey }) => {
  const router = useRouter();
  const { data, isLoading, error, refetch } = useLegalDoc(docKey);
  const meta = DOC_META[docKey];

  // Scroll to a hash anchor once the document resolves (the anchor element only
  // exists after data renders). Runs on docKey change too, since useLegalDoc
  // caches per docType.
  useEffect(() => {
    if (!data || typeof window === 'undefined') return;
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [data]);

  const related = DOC_ORDER.filter((t) => t !== docKey);

  // A not-published document (404) is a publication state, not a failure: the
  // type is valid but no current row exists — the shape a database has when 081
  // added the enum label before 082 published its content. It reads differently
  // from a 5xx (our fault, and it carries a public reference code) and from a
  // transport failure (the reader's connection), so each gets its own copy.
  // Before this split all three rendered the same "Unable to load" card.
  const errorView =
    error instanceof ApiError && error.status === 404
      ? {
          title: `${meta.title} is not published yet`,
          description: 'This document has not been published yet. Please check back later.',
          canRetry: false,
        }
      : error instanceof ApiError && error.status >= 500
        ? {
            title: `Unable to load ${meta.title.toLowerCase()}`,
            description: error.incidentId
              ? `Something went wrong on our side. Reference: ${error.incidentId}`
              : 'Something went wrong on our side. Please try again later.',
            canRetry: true,
          }
        : {
            title: `Unable to load ${meta.title.toLowerCase()}`,
            description: 'Please check your connection and try again.',
            canRetry: true,
          };

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      {error ? (
        <MarketingSection>
          <EmptyState
            title={errorView.title}
            description={errorView.description}
            icon={<I.Info size={28} />}
            action={
              errorView.canRetry ? (
                <Btn variant="outline" onClick={() => refetch()}>
                  Retry
                </Btn>
              ) : undefined
            }
          />
        </MarketingSection>
      ) : isLoading ? (
        <MarketingSection>
          <div className="max-w-3xl space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <StudentSkeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        </MarketingSection>
      ) : data ? (
        <>
          <PageHero
            eyebrow="Legal"
            title={meta.title}
            lead={meta.lead}
            meta={
              <>
                <StudentBadge variant="info">Version {data.version}</StudentBadge>
                <StudentBadge variant="info">Effective {data.effective_date}</StudentBadge>
                <StudentBadge variant="success">Current</StudentBadge>
              </>
            }
          />
          <MarketingSection size="sm">
            <div className="max-w-3xl">
              <StudentCard className="p-6 md:p-8">
                {data.content.split('\n\n').map((block, i) => {
                  // A line written as "## Heading" (or # / ###) becomes a
                  // slug-id heading, so a section of any published doc is
                  // deep-linkable (e.g. /privacy#your-rights).
                  const heading = /^#{1,3}\s+(.*)$/.exec(block.trim());
                  if (heading) {
                    const text = heading[1].trim();
                    return (
                      <h2
                        key={i}
                        id={slugify(text)}
                        className="mb-3 mt-6 scroll-mt-24 text-base font-bold text-lumina-foreground first:mt-0"
                      >
                        {text}
                      </h2>
                    );
                  }
                  return (
                    <p
                      key={i}
                      className="mb-4 text-sm leading-relaxed text-lumina-muted-foreground last:mb-0"
                    >
                      {block}
                    </p>
                  );
                })}
              </StudentCard>

              {/* The document index. Every legal page carries every other one, so
                  a reader who lands on /fees from a payment screen can reach the
                  Refund Policy or the Privacy Notice in one click — the linked
                  footer and the consent line point here. */}
              <div className="mt-6">
                <p className="text-sm font-bold uppercase tracking-wide text-lumina-foreground">
                  Related documents
                </p>
                <StudentCard className="mt-3 divide-y divide-lumina-border">
                  {related.map((t) => (
                    <button
                      key={t}
                      onClick={() => router.push(LEGAL_DOC_ROUTES[t])}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-lumina-muted/60"
                    >
                      <span>
                        <span className="block text-sm font-bold text-lumina-foreground">
                          {DOC_META[t].title}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-lumina-muted-foreground">
                          {DOC_META[t].lead}
                        </span>
                      </span>
                      <I.ChevronRight size={18} className="shrink-0 text-lumina-muted-foreground" />
                    </button>
                  ))}
                </StudentCard>
              </div>
            </div>
          </MarketingSection>
        </>
      ) : null}
    </LuminaPageShell>
  );
};

// The public route for each published document type. Kept beside the page so a
// doc type and its URL can never drift apart, and so the footer, the sitemap and
// the routes themselves read the same map.
export const LEGAL_DOC_ROUTES: Record<LegalDocType, string> = {
  terms: '/terms',
  refund_policy: '/refund-policy',
  privacy: '/privacy',
  fee_schedule: '/fees',
  service_levels: '/support-sla',
};