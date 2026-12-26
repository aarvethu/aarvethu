'use client';
// /careers — the career-partner hub (v4 workflows V20–V21).
//
// Reads the sample opportunity list through useCareerOpportunities and keeps
// the company strip static until the partner API ships. Applications are a
// sandbox: a reference is shown and nothing is submitted.

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EdButton, EdContainer, EdHeading } from '@/components/editorial/kit';
import {
  CareerDialog,
  CatalogueEmpty,
  CatalogueError,
  CatalogueSkeleton,
  CountLine,
  FilterGroup,
  OpportunityCard,
  SearchBox,
} from '@/features/partners/catalogue-ui';
import { useCareerOpportunities } from '@/features/partners/use-catalogue';
import { isCareerHubEnabled } from '@/lib/campus-modules';
import { useModuleFlags } from '@/lib/use-module-flags';
import { useAuth } from '@/lib/auth-context';
import {
  CAREER_COMPANIES,
  companyById,
  type CareerOpportunity,
} from '@/lib/partner-catalogue';

const TYPES = ['All', 'Internship', 'Job', 'Apprenticeship', 'Training'];
const MODES = ['All modes', 'On-site', 'Remote', 'Hybrid'];

const MONOGRAMS = [
  'bg-ed-sky text-ed-blue-deep',
  'bg-ed-mint text-ed-mint-ink',
  'bg-ed-butter text-ed-ink',
  'bg-ed-peach text-ed-orange-deep',
];

export default function CareersPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: moduleFlags } = useModuleFlags(Boolean(user));
  const { data, loading, error, retry } = useCareerOpportunities();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('All');
  const [mode, setMode] = useState('All modes');
  const [selected, setSelected] = useState<CareerOpportunity | null>(null);

  const opportunities = useMemo(() => {
    if (!data) return [];
    const term = query.trim().toLowerCase();
    return data.filter((opportunity) => {
      if (type !== 'All' && opportunity.type !== type) return false;
      if (mode !== 'All modes' && opportunity.mode !== mode) return false;
      if (!term) return true;
      const company = companyById(opportunity.companyId);
      return [
        opportunity.title,
        opportunity.location,
        company?.name ?? '',
        company?.industry ?? '',
        ...opportunity.skills,
      ]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [data, query, type, mode]);

  const reset = () => {
    setQuery('');
    setType('All');
    setMode('All modes');
  };

  if (!isCareerHubEnabled(moduleFlags)) {
    return (
      <>
        <EdHeading
          label="Career partners"
          title="Career opportunities are not open yet."
          lead="The career partner hub is being prepared and is not available right now."
        >
          <EdButton variant="secondary" onClick={() => router.push('/partner')}>
            Become a career partner
          </EdButton>
        </EdHeading>
        <section className="py-10 md:py-14">
          <EdContainer>
            <p className="text-sm text-ed-body">
              Check back soon. Students can keep browsing colleges and guidance on AARVETHU in the meantime.
            </p>
          </EdContainer>
        </section>
      </>
    );
  }

  return (
    <>
      <EdHeading
        label="Career partners"
        title="Work experience before you graduate."
        lead="Internships, apprenticeships and entry-level roles. No fee to apply."
      >
        <EdButton variant="secondary" onClick={() => router.push('/partner')}>
          Become a career partner
        </EdButton>
      </EdHeading>

      <section className="border-b border-ed-line bg-ed-cream py-8">
        <EdContainer>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-ed-muted">
            Hiring with AARVETHU
          </h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CAREER_COMPANIES.map((company, index) => (
              <li
                key={company.id}
                className="flex items-center gap-3 rounded-xl border border-ed-line bg-ed-paper p-3"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${
                    MONOGRAMS[index % MONOGRAMS.length]
                  }`}
                  aria-hidden
                >
                  {company.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-snug text-ed-ink">
                    {company.name}
                  </span>
                  <span className="block truncate text-xs text-ed-muted">
                    {company.industry} · {company.roles} {company.roles === 1 ? 'role' : 'roles'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </EdContainer>
      </section>

      <section className="border-b border-ed-line bg-ed-cream pb-8">
        <EdContainer className="space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder="Search role, company or skill"
              label="Search career opportunities"
            />
            <CountLine shown={opportunities.length} total={data?.length ?? 0} noun="open roles" />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <FilterGroup label="Type" options={TYPES} value={type} onChange={setType} />
            <FilterGroup label="Mode" options={MODES} value={mode} onChange={setMode} />
          </div>

          {(query || type !== 'All' || mode !== 'All modes') && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-11 items-center gap-1.5 text-sm font-semibold text-ed-blue hover:text-ed-blue-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ed-blue"
            >
              Clear filters
            </button>
          )}
        </EdContainer>
      </section>

      <section className="py-10 md:py-14">
        <EdContainer>
          {loading && <CatalogueSkeleton />}
          {!loading && error && <CatalogueError onRetry={retry} />}
          {!loading && !error && opportunities.length === 0 && (
            <CatalogueEmpty
              title="No roles match these filters."
              action="Clear filters"
              onAction={reset}
            />
          )}
          {!loading && !error && opportunities.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {opportunities.map((opportunity) => (
                <OpportunityCard
                  key={opportunity.id}
                  opportunity={opportunity}
                  onApply={() => setSelected(opportunity)}
                />
              ))}
            </div>
          )}
        </EdContainer>
      </section>

      <section className="border-t border-ed-line bg-ed-sand/60 py-10">
        <EdContainer className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-ed-ink">Every application is free.</h2>
            <p className="mt-1 text-sm text-ed-body">
              Partners pay to post. Students never pay to apply.
            </p>
          </div>
          <EdButton variant="secondary" onClick={() => router.push('/verify')}>
            Verify a certificate
          </EdButton>
        </EdContainer>
      </section>

      <CareerDialog opportunity={selected} onClose={() => setSelected(null)} />
    </>
  );
}
