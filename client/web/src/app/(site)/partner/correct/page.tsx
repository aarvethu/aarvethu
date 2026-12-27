'use client';
// /partner/correct — correction resubmission from the personal link
// (flow PUB-REQ-CORRECT). An invalid, used or expired link never reveals
// application details; it asks the applicant to request a replacement.
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { EdContainer, EdPage, Eyebrow } from '@/components/editorial/kit';
import { Btn } from '@/components/ui';
import { PartnerApplicationForm } from '@/components/partner-application-form';
import { isPartnerApplicationKind, type PartnerApplicationKind } from '@/lib/partner-onboarding';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function CorrectBody() {
  const params = useSearchParams();
  const id = (params.get('id') ?? '').trim();
  const token = (params.get('token') ?? '').trim();
  const rawType = params.get('type');
  const kind: PartnerApplicationKind = isPartnerApplicationKind(rawType) ? rawType : 'guide';
  const [accepted, setAccepted] = useState(false);
  const validLink = UUID_RE.test(id) && UUID_RE.test(token);

  return (
    <EdPage>
      <div className="public-content">
        <EdContainer className="py-8 lg:py-12">
          <Eyebrow>Partner with us</Eyebrow>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ed-ink">
            Correct your application
          </h1>
          {!validLink ? (
            <div className="mt-4 max-w-[72ch] space-y-3">
              <p className="text-sm text-ed-ink-soft">
                This correction link is incomplete. Open the latest link from our email, or reply
                to that email to ask for a replacement link.
              </p>
              <Link href="/partner" className="inline-flex min-h-[40px] items-center text-sm font-semibold text-ed-ink underline">
                Back to Partner with us
              </Link>
            </div>
          ) : !accepted ? (
            <div className="mt-4 max-w-[72ch] space-y-3">
              <p className="text-sm text-ed-ink-soft">
                This link is personal and lets you update the details of your partner
                application. Click below to continue.
              </p>
              <Btn tone="action" onClick={() => setAccepted(true)}>
                Update my application
              </Btn>
            </div>
          ) : (
            <div className="mt-6">
              <PartnerApplicationForm
                initialKind={kind}
                lockKind
                resubmit={{ applicationId: id, token }}
              />
            </div>
          )}
        </EdContainer>
      </div>
    </EdPage>
  );
}

export default function PartnerCorrectPage() {
  return (
    <Suspense fallback={null}>
      <CorrectBody />
    </Suspense>
  );
}
