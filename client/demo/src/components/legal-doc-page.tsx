'use client';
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
import { EmptyState, Btn, TSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { useLegalDoc, type LegalDocType } from '@/hooks/use-legal-doc';
import { ApiError } from '@/lib/api-client';
import { RichText } from '@/components/rich-text';
import { EdPage, EdContainer } from '@/components/editorial/kit';
import legalArt from '@/assets/illustrations/legal.jpg';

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
  contact: {
    title: 'Contact & Grievances',
    lead: 'Who operates AARVETHU, how to reach support, and how to escalate a formal grievance.',
  },
  guide_partner_agreement: {
    title: 'Guide Partner Agreement',
    lead: 'What a Student Guide or Dedicated Guide undertakes on AARVETHU: honest guidance, student confidentiality, free guidance to students, and no payments for admissions.',
  },
};

// slugify turns a rendered heading into a stable HTML anchor id, so a
// cross-link into a section of a DB-managed document resolves against content the
// admin console can edit (the anchors survive an edit to the body text). The
// heading-id decoration now lives in <RichText>, which both this page and the
// Contact page use.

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

  const allDocs = DOC_ORDER;

  return (
    <EdPage>
      <header className="relative overflow-hidden pt-3 pb-8 md:pt-5 md:pb-10">
        <div className="ed-grain pointer-events-none absolute inset-0 opacity-60" />
        <EdContainer className="relative grid items-start gap-10 lg:grid-cols-[1.4fr_1fr]">
          <div className="ed-rise">
            <h1 className="font-display text-3xl font-extrabold leading-[1.05] tracking-tight md:text-4xl">{meta.title}</h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-ed-body">{meta.lead}</p>
            {data && (
              <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-[#D3F1E3] px-3 py-1.5 text-[#064E3B]">● Current version</span>
                <span className="rounded-full border border-ed-line bg-ed-paper px-3 py-1.5 text-ed-body">Version {data.version}</span>
                <span className="rounded-full border border-ed-line bg-ed-paper px-3 py-1.5 text-ed-body">Effective {data.effective_date}</span>
              </div>
            )}
          </div>
          <div className="ed-rise ed-rise-2 hidden lg:block">
            <div className="overflow-hidden rounded-[2rem] border border-ed-line">
              <img src={legalArt.src} alt="Documents protected by a shield, with a balance scale and clock" width={1200} height={1000} className="w-full" />
            </div>
          </div>
        </EdContainer>
      </header>

      <section className="bg-ed-sand/60 py-8 md:py-12">
        <EdContainer className="grid gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="lg:hidden">
            <label className="sr-only" htmlFor="legal-jump">Jump to document</label>
            <TSelect
              id="legal-jump"
              value={docKey}
              onChange={(e) => router.push(LEGAL_DOC_ROUTES[e.target.value as LegalDocType])}
              className="min-h-[44px] w-full rounded-xl border border-ed-line bg-ed-paper px-3 text-sm font-medium text-ed-ink"
            >
              {allDocs.map((t) => (
                <option key={t} value={t}>{DOC_META[t].title}</option>
              ))}
            </TSelect>
          </div>
          <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-28 lg:self-start">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-ed-body">Documents</p>
            <nav className="mt-4 flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-1 lg:overflow-visible">
              {allDocs.map((t) => {
                const active = t === docKey;
                return (
                  <button
                    key={t}
                    onClick={() => router.push(LEGAL_DOC_ROUTES[t])}
                    className={`flex shrink-0 items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold transition-colors ${
                      active ? 'bg-ed-ink text-white' : 'bg-ed-paper text-ed-body hover:text-ed-ink lg:bg-transparent lg:hover:bg-ed-paper'
                    }`}
                  >
                    {DOC_META[t].title}
                    {active && <I.ChevronRight size={16} className="hidden lg:block" />}
                  </button>
                );
              })}
            </nav>
            <div className="mt-6 hidden rounded-2xl bg-ed-paper p-5 lg:block">
              <p className="font-semibold">Need help with a policy?</p>
              <p className="mt-1 text-sm text-ed-body">Our Grievance Officer replies within 2 working days.</p>
              <button onClick={() => router.push('/contact')} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-ed-blue">
                Contact support <I.ArrowR size={14} />
              </button>
            </div>
          </aside>

          <div className="min-w-0 lg:col-span-9 max-w-[72ch]">
            {error ? (
              <div className="ed-card p-6">
                <EmptyState
                  title={errorView.title}
                  description={errorView.description}
                  icon={<I.Info size={16} />}
                  action={
                    errorView.canRetry ? (
                      <Btn variant="outline" onClick={() => refetch()}>
                        Retry
                      </Btn>
                    ) : undefined
                  }
                />
              </div>
            ) : isLoading ? (
              <div className="ed-card space-y-3 p-8">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <StudentSkeleton key={i} className="h-4 w-full" />
                ))}
              </div>
            ) : data ? (
              <article className="ed-card ed-prose p-6 md:p-12">
                <RichText content={data.content} />
              </article>
            ) : null}

            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {related.slice(0, 2).map((t) => (
                <button key={t} onClick={() => router.push(LEGAL_DOC_ROUTES[t])} className="ed-card ed-lift p-6 text-left">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-ed-body">Related</span>
                  <p className="mt-2 font-display text-lg font-bold">{DOC_META[t].title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-ed-body">{DOC_META[t].lead}</p>
                </button>
              ))}
            </div>
          </div>
        </EdContainer>
      </section>
    </EdPage>
  );
};

export const LEGAL_DOC_ROUTES: Record<LegalDocType, string> = {
  terms: '/terms',
  refund_policy: '/refund-policy',
  privacy: '/privacy',
  fee_schedule: '/fees',
  service_levels: '/support-sla',
  contact: '/contact',
  guide_partner_agreement: '/guide-agreement',
};