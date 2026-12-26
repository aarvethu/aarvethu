'use client';
// /learning — the learning-partner catalogue (v4 workflows V18–V19).
//
// Reads the sample catalogue through useLearningProgrammes until the learning
// partner API ships. Filters, detail dialog and the lead form are real UI; the
// lead is a sandbox and stores nothing.

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { EdButton, EdContainer, EdHeading } from '@/components/editorial/kit';
import {
  CatalogueEmpty,
  CatalogueError,
  CatalogueSkeleton,
  CountLine,
  FilterGroup,
  LearningCard,
  LearningDialog,
  SearchBox,
} from '@/features/partners/catalogue-ui';
import { useLearningProgrammes } from '@/features/partners/use-catalogue';
import { isLearningCatalogueEnabled } from '@/lib/campus-modules';
import { useModuleFlags } from '@/lib/use-module-flags';
import { useAuth } from '@/lib/auth-context';
import type { LearningProgramme } from '@/lib/partner-catalogue';

const CATEGORIES = ['All', 'Technology', 'Test prep', 'Design', 'Language', 'Business', 'Vocational'];
const MODES = ['All modes', 'Online', 'Classroom', 'Hybrid'];

export default function LearningPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: moduleFlags } = useModuleFlags(Boolean(user));
  const { data, loading, error, retry } = useLearningProgrammes();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [mode, setMode] = useState('All modes');
  const [selected, setSelected] = useState<LearningProgramme | null>(null);

  const programmes = useMemo(() => {
    if (!data) return [];
    const term = query.trim().toLowerCase();
    return data.filter((programme) => {
      if (category !== 'All' && programme.category !== category) return false;
      if (mode !== 'All modes' && programme.mode !== mode) return false;
      if (!term) return true;
      return [programme.title, programme.provider, programme.category, ...programme.syllabus]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [data, query, category, mode]);

  const reset = () => {
    setQuery('');
    setCategory('All');
    setMode('All modes');
  };

  if (!isLearningCatalogueEnabled(moduleFlags)) {
    return (
      <>
        <EdHeading
          label="Learning partners"
          title="Learning partners are not open yet."
          lead="The learning partner catalogue is being prepared and is not available right now."
        >
          <EdButton variant="secondary" onClick={() => router.push('/partner')}>
            Become a learning partner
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
        label="Learning partners"
        title="Courses that go beyond the syllabus."
        lead="Test prep, languages, design and technical skills from approved providers."
      >
        <EdButton variant="secondary" onClick={() => router.push('/partner')}>
          Become a learning partner
        </EdButton>
      </EdHeading>

      <section className="border-b border-ed-line bg-ed-cream py-8">
        <EdContainer className="space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder="Search programme or provider"
              label="Search learning programmes"
            />
            <CountLine shown={programmes.length} total={data?.length ?? 0} noun="programmes" />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <FilterGroup label="Category" options={CATEGORIES} value={category} onChange={setCategory} />
            <FilterGroup label="Mode" options={MODES} value={mode} onChange={setMode} />
          </div>

          {(query || category !== 'All' || mode !== 'All modes') && (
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
          {!loading && !error && programmes.length === 0 && (
            <CatalogueEmpty
              title="No programmes match these filters."
              action="Clear filters"
              onAction={reset}
            />
          )}
          {!loading && !error && programmes.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {programmes.map((programme) => (
                <LearningCard
                  key={programme.id}
                  programme={programme}
                  onOpen={() => setSelected(programme)}
                />
              ))}
            </div>
          )}
        </EdContainer>
      </section>

      <section className="border-t border-ed-line bg-ed-sand/60 py-10">
        <EdContainer className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-bold text-ed-ink">Pay once. No platform fee.</h2>
            <p className="mt-1 text-sm text-ed-body">
              Programme fees go to the provider. AARVETHU does not charge students to enquire.
            </p>
          </div>
          <EdButton variant="secondary" onClick={() => router.push('/membership')}>
            Membership
          </EdButton>
        </EdContainer>
      </section>

      <LearningDialog programme={selected} onClose={() => setSelected(null)} />
    </>
  );
}
