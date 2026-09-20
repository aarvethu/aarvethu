// CompareCollegePicker — comparison-builder candidate discovery (§6.1s).
// All sections use verified catalog reads; no recommendation data is invented.
'use client';

import { forwardRef, useDeferredValue, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CollegeCardRow } from '@/components/college-card';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { useColleges, type CollegeCard } from '@/hooks/use-colleges';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import { useStudentProfile } from '@/features/student/hooks';

type CompareCollegePickerProps = {
  selected: string[];
  firstSelected?: CollegeDetail;
  addDisabled: boolean;
  onAdd: (id: string) => void;
  mutationError?: string | null;
  pendingId?: string | null;
  expanded: boolean;
  onExpand: () => void;
};

type PickerSection = {
  label: string;
  chip?: string;
  colleges: CollegeCard[];
};

function addUnique(
  colleges: CollegeCard[],
  seen: Set<string>,
  selected: Set<string>,
): CollegeCard[] {
  return colleges.filter((college) => {
    if (selected.has(college.id) || seen.has(college.id)) return false;
    seen.add(college.id);
    return true;
  });
}

export const CompareCollegePicker = forwardRef<HTMLInputElement, CompareCollegePickerProps>(
  function CompareCollegePicker(
    {
      selected,
      firstSelected,
      addDisabled,
      onAdd,
      mutationError,
      pendingId,
      expanded,
      onExpand,
    },
    searchInputRef,
  ) {
    const router = useRouter();
    const { data: profileData } = useStudentProfile();
    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(query);
    const searchTerm = deferredQuery.trim();
    const isSearching = query.trim().length > 0;

    const savedQuery = useColleges({ limit: 100 });
    const relation = useMemo(
      () =>
        firstSelected?.state
          ? { label: 'Same state', filters: { state: firstSelected.state, sort: 'rating', limit: 8 } }
          : firstSelected?.institution_type
            ? {
                label: 'Same institution type',
                filters: { institutionType: firstSelected.institution_type, sort: 'rating', limit: 8 },
              }
            : null,
      [firstSelected?.institution_type, firstSelected?.state],
    );
    const relatedQuery = useColleges(relation?.filters, { enabled: !!relation });
    const popularQuery = useColleges({ sort: 'rating', limit: 8 });
    const searchQuery = useColleges(
      { query: searchTerm, sort: 'rating', limit: 8 },
      {
        enabled: searchTerm.length > 0,
        placeholderData: (previous) => previous,
      },
    );

    const sections = useMemo<PickerSection[]>(() => {
      if (isSearching) {
        const selectedSet = new Set(selected);
        const colleges = (searchQuery.data?.colleges || []).filter(
          (college) => !selectedSet.has(college.id),
        );
        return [{ label: 'Results', colleges }];
      }

      const selectedSet = new Set(selected);
      const seen = new Set<string>();
      const savedIds = new Set(profileData?.saved_colleges || []);
      const saved = addUnique(
        (savedQuery.data?.colleges || []).filter((college) => savedIds.has(college.id)),
        seen,
        selectedSet,
      );
      const related = addUnique(relatedQuery.data?.colleges || [], seen, selectedSet);
      const popular = addUnique(popularQuery.data?.colleges || [], seen, selectedSet);

      return [
        ...(saved.length ? [{ label: 'Saved colleges', colleges: saved }] : []),
        ...(relation && related.length
          ? [{ label: 'Colleges like your first choice', chip: relation.label, colleges: related }]
          : []),
        { label: 'Popular verified colleges', colleges: popular },
      ];
    }, [
      isSearching,
      popularQuery.data?.colleges,
      profileData?.saved_colleges,
      relatedQuery.data?.colleges,
      relation,
      savedQuery.data?.colleges,
      searchQuery.data?.colleges,
      selected,
    ]);

    if (!expanded) {
      return (
        <StudentCard className="p-4 sm:p-5">
          <button
            type="button"
            onClick={onExpand}
            className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2"
          >
            <span>
              <span className="block text-sm font-semibold text-lumina-foreground">
                {selected.length} of 5 selected
              </span>
              <span className="mt-0.5 block text-xs text-lumina-muted-foreground">
                Add another college
              </span>
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lumina-primary/10 text-lumina-primary">
              <I.Plus size={18} />
            </span>
          </button>
        </StudentCard>
      );
    }

    const browseLoading =
      savedQuery.isLoading || popularQuery.isLoading || (!!relation && relatedQuery.isLoading);
    const loading = isSearching ? !searchTerm || searchQuery.isLoading : browseLoading;
    const queryFailed = isSearching
      ? searchQuery.isError
      : savedQuery.isError || popularQuery.isError || (!!relation && relatedQuery.isError);
    const visibleCount = sections.reduce((total, section) => total + section.colleges.length, 0);

    function retryQueries() {
      if (isSearching) {
        void searchQuery.refetch();
        return;
      }
      void Promise.all([
        savedQuery.refetch(),
        popularQuery.refetch(),
        ...(relation ? [relatedQuery.refetch()] : []),
      ]);
    }

    return (
      <StudentCard className="p-4 sm:p-6">
        <div className="mb-5">
          <h2 className="text-2xl font-semibold text-lumina-foreground">Choose colleges</h2>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Search or add from your saved and popular verified colleges.
          </p>
        </div>

        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-lumina-muted-foreground">
            <I.Search size={17} />
          </span>
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search college, city or state…"
            aria-label="Search college, city or state"
            className="aur-input min-h-[44px] w-full rounded-xl py-2.5 pl-10 pr-3 text-sm outline-none"
          />
        </div>

        {mutationError ? (
          <StudentInlineError className="mt-4">{mutationError}</StudentInlineError>
        ) : null}

        {queryFailed ? (
          <StudentInlineError className="mt-4 flex items-center justify-between gap-3">
            <span>Couldn&apos;t load colleges.</span>
            <button type="button" onClick={retryQueries} className="min-h-[32px] font-semibold underline">
              Retry
            </button>
          </StudentInlineError>
        ) : loading ? (
          <div className="mt-5 space-y-3" aria-label="Loading colleges">
            {[0, 1, 2, 3, 4].map((item) => (
              <StudentSkeleton key={item} className="h-[72px] rounded-2xl" />
            ))}
          </div>
        ) : visibleCount === 0 ? (
          <p className="py-10 text-center text-sm text-lumina-muted-foreground">
            {isSearching
              ? `No verified colleges match “${query.trim()}”.`
              : 'No additional verified colleges are available right now.'}
          </p>
        ) : (
          <div className="mt-6 space-y-6">
            {sections.map((section) =>
              section.colleges.length ? (
                <section key={section.label}>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-lumina-foreground">
                      {section.label}
                    </h3>
                    {section.chip ? (
                      <span className="rounded-full bg-lumina-primary/10 px-2.5 py-1 text-[10px] font-semibold text-lumina-primary">
                        {section.chip}
                      </span>
                    ) : null}
                  </div>
                  <div className="space-y-3">
                    {section.colleges.map((college) => (
                      <CollegeCardRow
                        key={college.id}
                        mode="compare-picker"
                        c={college}
                        onView={() => router.push(`/colleges/${college.id}`)}
                        onAddCompare={() => onAdd(college.id)}
                        addPending={pendingId === college.id}
                        addDisabled={addDisabled}
                      />
                    ))}
                  </div>
                </section>
              ) : null,
            )}
          </div>
        )}
      </StudentCard>
    );
  },
);
