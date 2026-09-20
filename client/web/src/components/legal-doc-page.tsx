// legal-doc-page.tsx — shared layout for the Terms & Conditions and Refund
// Policy pages (home-page standard §6.1d). One layout for both docs guarantees
// identical polish: version/effective meta as a TrustBadge row, Skeleton shimmer
// while loading, EmptyState with retry on error, and a "Related documents"
// cross-link card (Terms ↔ Refund).
import React from 'react';
import { useRouter } from 'next/navigation';
import { T, C } from '@/lib/tokens';
import { Card, EmptyState, Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useLegalDoc } from '@/hooks/use-legal-doc';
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
    <LuminaPageShell maxWidth="page" dock={false}>
        {error ? (
          <EmptyState
            title={`Unable to load ${meta.title.toLowerCase()}`}
            description="Please try again later."
            icon={<I.Info size={28} />}
            action={
              <Btn variant="outline" tone="trust" onClick={() => refetch()}>
                Retry
              </Btn>
            }
          />
        ) : isLoading ? (
          <div className="max-w-3xl space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <StudentSkeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        ) : data ? (
          <div className="max-w-3xl">
            {/* Page header — enterprise style */}
            <header className="mb-5">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.trust }}>
                {meta.eyebrow}
              </p>
              <h1 className="mt-2 text-3xl md:text-4xl font-black tracking-tight" style={{ color: T.ink }}>
                {meta.title}
              </h1>
            </header>
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <StudentBadge variant="info">Version {data.version}</StudentBadge>
              <StudentBadge variant="info">Effective {data.effective_date}</StudentBadge>
              <StudentBadge variant="success">Current</StudentBadge>
            </div>
            <Card className="p-6 md:p-8">
              {data.content.split('\n\n').map((p, i) => (
                <p key={i} className="text-sm leading-relaxed mb-4 last:mb-0" style={{ color: T.body }}>
                  {p}
                </p>
              ))}
            </Card>

            {/* Related document cross-link */}
            <Card className="p-5 mt-6 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold" style={{ color: C.muted }}>
                  {meta.relatedLabel}
                </p>
                <p className="font-bold text-sm mt-0.5" style={{ color: T.ink }}>
                  {meta.relatedTitle}
                </p>
              </div>
              <Btn variant="outline" tone="trust" onClick={() => router.push(meta.relatedHref)}>
                Read →
              </Btn>
            </Card>
          </div>
        ) : null}
    </LuminaPageShell>
  );
};
