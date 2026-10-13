// legal-doc-page.tsx — shared layout for the Terms & Conditions and Refund
// Policy pages. Assembled from the public block library (§6.1ar): the shared
// PageHero header (Legal eyebrow + version/effective meta), a StudentCard body,
// and a "Related documents" cross-link card. One layout for both docs guarantees
// identical polish: Skeleton shimmer while loading, EmptyState with retry on
// error, and the Terms ↔ Refund cross-link.
import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { EmptyState, Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { useLegalDoc } from '@/hooks/use-legal-doc';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

const DOC_META: Record<
  'terms' | 'refund_policy',
  { title: string; eyebrow: string; relatedLabel: string; relatedTitle: string; relatedHref: string }
> = {
  terms: {
    title: 'Terms & Conditions',
    eyebrow: 'Legal',
    relatedLabel: 'Related document',
    relatedTitle: 'Refund Policy',
    relatedHref: '/refund-policy',
  },
  refund_policy: {
    title: 'Refund Policy',
    eyebrow: 'Legal',
    relatedLabel: 'Related document',
    relatedTitle: 'Terms & Conditions',
    relatedHref: '/terms',
  },
};

// slugify turns a rendered heading into a stable HTML anchor id, so a
// cross-link like /terms#privacy-notice resolves against DB-managed content
// (option A, 2026-10-13 — no migration, no standalone /privacy route).
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const LegalDocPage: React.FC<{ docKey: 'terms' | 'refund_policy' }> = ({ docKey }) => {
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

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      {error ? (
        <MarketingSection>
          <EmptyState
            title={`Unable to load ${meta.title.toLowerCase()}`}
            description="Please try again later."
            icon={<I.Info size={28} />}
            action={
              <Btn variant="outline" onClick={() => refetch()}>
                Retry
              </Btn>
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
            eyebrow={meta.eyebrow}
            title={meta.title}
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
                  // slug-id heading, which is what makes #privacy-notice work.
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

              <StudentCard className="mt-6 flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-semibold text-lumina-muted-foreground">
                    {meta.relatedLabel}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-lumina-foreground">
                    {meta.relatedTitle}
                  </p>
                </div>
                <Btn variant="outline" onClick={() => router.push(meta.relatedHref)}>
                  Read →
                </Btn>
              </StudentCard>
            </div>
          </MarketingSection>
        </>
      ) : null}
    </LuminaPageShell>
  );
};
