// legal-doc-page.tsx — shared layout for the Terms & Conditions and Refund
// Policy pages. Assembled from the public block library (§6.1ar): the shared
// PageHero header (Legal eyebrow + version/effective meta), a StudentCard body,
// and a "Related documents" cross-link card. One layout for both docs guarantees
// identical polish: Skeleton shimmer while loading, EmptyState with retry on
// error, and the Terms ↔ Refund cross-link.
import React from 'react';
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

export const LegalDocPage: React.FC<{ docKey: 'terms' | 'refund_policy' }> = ({ docKey }) => {
  const router = useRouter();
  const { data, isLoading, error, refetch } = useLegalDoc(docKey);
  const meta = DOC_META[docKey];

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
                {data.content.split('\n\n').map((p, i) => (
                  <p
                    key={i}
                    className="mb-4 text-sm leading-relaxed text-lumina-muted-foreground last:mb-0"
                  >
                    {p}
                  </p>
                ))}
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
