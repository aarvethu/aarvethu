'use client';
// /partner/apply — the Wave 2 full partner-application form
// (flows PUB-APPLY-GUIDE / COLLEGE / LEARNING / CAREER).
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { EdContainer, EdPage, Eyebrow } from '@/components/editorial/kit';
import { PartnerApplicationForm } from '@/components/partner-application-form';
import { isPartnerApplicationKind, type PartnerApplicationKind } from '@/lib/partner-onboarding';

function ApplyBody() {
  const params = useSearchParams();
  const raw = params.get('type');
  const kind: PartnerApplicationKind = isPartnerApplicationKind(raw) ? raw : 'college';
  return (
    <EdPage>
      <div className="public-content">
        <EdContainer className="py-8 lg:py-12">
          <Eyebrow>Partner with us</Eyebrow>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ed-ink">
            Apply as a partner
          </h1>
          <p className="mt-2 max-w-[72ch] text-sm text-ed-ink-soft">
            Tell us about your organisation. We review every application before opening an account.
          </p>
          <div className="mt-6">
            <PartnerApplicationForm initialKind={kind} />
          </div>
        </EdContainer>
      </div>
    </EdPage>
  );
}

export default function PartnerApplyPage() {
  return (
    <Suspense fallback={null}>
      <ApplyBody />
    </Suspense>
  );
}
