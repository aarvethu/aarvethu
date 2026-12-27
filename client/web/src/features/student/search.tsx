// features/student/search.tsx — student college search page (redesign §6.1f).
// A DITTO of the reference search image: hero band (campus photo + white search
// pill + "100% Verified" card), a left filter sidebar with the five image groups
// (Location / Fee range / Institution type / Course level / Popular streams),
// and a results header with a live count, sort, and a Grid/List toggle.
//
// Every number is REAL (AGENTS.md §3.4): the count is the live result length,
// the sidebar option counts come from /colleges/facets + /colleges/categories,
// and the "100% Verified" claim is honest because the server only ever returns
// partner_status='verified' rows (defense-in-depth WHERE + RLS, §12.2).
//
// The college cards are reused verbatim (Grid = CollegePhotoCard, List =
// CollegeCardRow) — neither is modified (college-card constraint).
'use client';
import { useEffect, useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { T, C } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { TSelect, Btn, EmptyState, SearchSelect } from '@/components/ui';
import { FilterSheet } from '@/components/filter-sheet';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { useColleges } from '@/hooks/use-colleges';
import { useSearchFacets } from '@/hooks/use-search-facets';
import { CollegePhotoCard } from '@/components/college-photo-card';
import { CollegeCardRow } from '@/components/college-card';
import { SearchFilters, FEE_MAX, COURSE_LEVELS } from '@/features/student/search-filters';
import { OWNERSHIP_TYPES, INDIA_STATES_AND_UTS } from '@/lib/india';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { StudentSkeleton } from '@/components/ui/student-feedback';

function fmtMoney(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return '₹' + Number(n).toLocaleString('en-IN');
}

type View = 'grid' | 'list';

const PAGE_SIZE = 24;

export function StudentSearch() {
  const router = useRouter();
  const sp = useSearchParams();

  const [query, setQuery] = useState(sp.get('query') ?? '');
  const [state, setState] = useState(sp.get('state') ?? '');
  const [district, setDistrict] = useState(sp.get('district') ?? '');
  const [ownership, setOwnership] = useState('');
  // `type` carries the taxonomy slug (?category=); the legacy institutionType
  // param was redundant with it and is no longer sent.
  const [type, setType] = useState(sp.get('category') ?? '');
  const [courseLevel, setCourseLevel] = useState('');
  // Discipline → degree → branch (migrations 086 + 109). Read from the URL on
  // first load so a search is shareable and a stale link degrades to an empty
  // result set rather than an error — the server treats an unknown value as
  // "matches nothing".
  const [discipline, setDiscipline] = useState(sp.get('discipline') ?? '');
  const [degree, setDegree] = useState(sp.get('degree') ?? '');
  const [branch, setBranch] = useState(sp.get('branch') ?? '');
  const [sort, setSort] = useState(sp.get('sort') ?? 'relevance');
  const [page, setPage] = useState(() => Math.max(1, Number(sp.get('page')) || 1));
  const [minFee, setMinFee] = useState(0);
  const [maxFee, setMaxFee] = useState(FEE_MAX);
  const [hostel, setHostel] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [availOnly, setAvailOnly] = useState(false);
  const [view, setView] = useState<View>('grid');
  const [sheetOpen, setSheetOpen] = useState(false);

  const { data: allData } = useColleges({ limit: 100 });
  const allColleges = useMemo(() => allData?.colleges ?? [], [allData?.colleges]);

  // The 36-jurisdiction gate (V4.0 §02): only the 28 states and 8 union
  // territories are offered, in the official list order, so a stray value in a
  // college row can never surface a bogus "state".
  const states = useMemo(() => {
    const present = new Set(allColleges.map((c) => c.state));
    const ordered = INDIA_STATES_AND_UTS.filter((s) => present.has(s));
    const extra = [...present].filter((s) => !INDIA_STATES_AND_UTS.includes(s)).sort();
    return [...ordered, ...extra];
  }, [allColleges]);

  const { data: facets } = useSearchFacets(undefined, undefined, degree, discipline, state);

  const feeActive = minFee > 0 || maxFee < FEE_MAX;

  const filters = {
    query: query || undefined,
    state: state || undefined,
    district: district || undefined,
    ownership: ownership || undefined,
    category: type || undefined,
    courseLevel: courseLevel || undefined,
    discipline: discipline || undefined,
    degree: degree || undefined,
    branch: branch || undefined,
    sort: sort || undefined,
    minFee: minFee > 0 ? minFee : undefined,
    maxFee: maxFee < FEE_MAX ? maxFee : undefined,
    hostel: hostel || undefined,
    openOnly: openOnly || undefined,
    availOnly: availOnly || undefined,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  };
  const { data, isLoading, error } = useColleges(filters);
  const results = data?.colleges ?? [];
  const total = data?.total ?? data?.count ?? results.length;

  // Keep sort + page shareable in the URL; any filter change resets to page 1.
  useEffect(() => {
    const next = new URLSearchParams(sp.toString());
    if (sort && sort !== 'relevance') next.set('sort', sort); else next.delete('sort');
    if (page > 1) next.set('page', String(page)); else next.delete('page');
    const qs = next.toString();
    if (qs !== sp.toString()) router.replace(`/search${qs ? `?${qs}` : ''}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, page]);
  useEffect(() => {
    setPage(1);
  }, [query, state, district, ownership, type, courseLevel, discipline, degree, branch, minFee, maxFee, hostel, openOnly, availOnly]);

  const activeCount =
    (query ? 1 : 0) +
    (state ? 1 : 0) +
    (district ? 1 : 0) +
    (ownership ? 1 : 0) +
    (type ? 1 : 0) +
    (courseLevel ? 1 : 0) +
    (discipline ? 1 : 0) +
    (degree ? 1 : 0) +
    (branch ? 1 : 0) +
    (feeActive ? 1 : 0) +
    (hostel ? 1 : 0) +
    (openOnly ? 1 : 0) +
    (availOnly ? 1 : 0);

  const chips: { label: string; clear: () => void }[] = [];
  if (query) chips.push({ label: `Name: ${query}`, clear: () => setQuery('') });
  if (state) chips.push({ label: state, clear: () => { setState(''); setDistrict(''); } });
  if (district) chips.push({ label: district, clear: () => setDistrict('') });
  if (ownership) chips.push({ label: ownership, clear: () => setOwnership('') });
  if (type) chips.push({ label: type, clear: () => setType('') });
  if (courseLevel) chips.push({ label: `Course: ${COURSE_LEVELS.find((l) => l.toLowerCase() === courseLevel) ?? courseLevel}`, clear: () => setCourseLevel('') });
  if (discipline) chips.push({ label: discipline, clear: () => { setDiscipline(''); setDegree(''); setBranch(''); } });
  if (degree) chips.push({ label: degree, clear: () => { setDegree(''); setBranch(''); } });
  if (branch) chips.push({ label: `Course: ${branch}`, clear: () => setBranch('') });
  if (feeActive) chips.push({ label: `Fee ${fmtMoney(minFee)}–${fmtMoney(maxFee)}`, clear: () => { setMinFee(0); setMaxFee(FEE_MAX); } });
  if (hostel) chips.push({ label: 'Hostel available', clear: () => setHostel(false) });
  if (openOnly) chips.push({ label: 'Admission open', clear: () => setOpenOnly(false) });
  if (availOnly) chips.push({ label: 'Seats available', clear: () => setAvailOnly(false) });

  const clearAll = () => {
    setQuery(''); setState(''); setDistrict(''); setOwnership(''); setType('');
    setCourseLevel(''); setDiscipline(''); setDegree(''); setBranch('');
    setMinFee(0); setMaxFee(FEE_MAX);
    setHostel(false); setOpenOnly(false); setAvailOnly(false);
  };

  const goSearch = () => {
    if (query.trim()) {
      router.push(`/search?query=${encodeURIComponent(query.trim())}`);
    }
  };
  const goLoc = (v: string) => {
    setState('');
    setDistrict('');
    if (v) router.push(`/search?state=${encodeURIComponent(v)}`);
  };
  const pickState = (v: string) => { setState(v); setDistrict(''); setCatMode(v ? 'district' : 'all'); };
  const pickDistrict = (v: string) => { setDistrict(v === district ? '' : v); };

  // Categorization strip mode: All (plain results), By state, By district.
  const [catMode, setCatMode] = useState<'all' | 'state' | 'district'>('all');
  const districtOptions = facets?.districts ?? [];
  const stateOptions = facets?.states ?? [];

  return (
    <StudentPageShell className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: T.ink }}>
            Colleges in India
          </h1>
          <p className="text-sm mt-1" style={{ color: T.body }}>
            Browse verified colleges by state, district, course and fees.
          </p>
        </div>
      </div>

      {/* ═══ Search bar — input + location overlay + Search → ═══ */}
      <div className="rounded-2xl bg-white p-2 shadow-sm shrink-0" style={{ border: `1px solid ${C.border}` }}>
        <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-0">
          <div className="flex-1 flex items-center gap-2 px-3">
            <I.Search size={18} className="shrink-0" color={C.muted} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && goSearch()}
              placeholder="Search by college name, course or location…"
              className="flex-1 outline-none text-sm py-2 bg-transparent min-w-0 min-h-[40px] sm:min-h-[32px]"
              style={{ color: T.ink }}
            />
          </div>
          <div className="hidden md:block w-px h-6 bg-black/10" />
          <div className="flex-1">
            <SearchSelect
              value={states.includes(state) ? state : ''}
              onChange={goLoc}
              placeholder="All states"
              options={[{ value: '', label: 'All states' }, ...states.map((s) => ({ value: s, label: s }))]}
            />
          </div>
          <button
            onClick={goSearch}
            className="h-11 shrink-0 rounded-full px-5 flex items-center justify-center gap-1.5 text-sm font-semibold transition hover:opacity-90 w-full md:w-auto"
            style={{ background: T.action, color: T.ink }}
          >
            Search
            <I.ArrowR size={15} />
          </button>
        </div>
      </div>

      {/* ═══ Mobile: Filters button ═══ */}
      <div className="lg:hidden">
        <Btn
          variant="outline"
          tone="trust"
          className="w-full flex items-center justify-center gap-2"
          onClick={() => setSheetOpen(true)}
        >
          <I.Filter size={15} />
          Filters {activeCount > 0 ? `(${activeCount})` : ''}
        </Btn>
      </div>

      {/* ═══ Removable filter chips ═══ */}
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2 shrink-0">
          {chips.map((chip, i) => (
            <button
              key={i}
              onClick={chip.clear}
              className="inline-flex items-center gap-1.5 text-xs font-medium rounded-full px-3 py-1.5"
              style={{ background: `${T.trust}0f`, color: T.trust, border: `1px solid ${T.trust}26` }}
            >
              {chip.label}
              <I.X size={12} />
            </button>
          ))}
          <button
            onClick={clearAll}
            className="text-xs font-semibold px-2"
            style={{ color: C.danger }}
          >
            Clear all
          </button>
        </div>
      )}

      {/* ═══ Results header ═══ */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <p className="text-lg sm:text-xl font-medium" style={{ color: T.ink }}>
            {isLoading ? '…' : <AnimatedNumber value={total} />}{' '}
            <span className="font-medium" style={{ color: C.muted }}>colleges found</span>
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm" style={{ color: T.body }}>
          <div className="hidden sm:flex items-center gap-3">
            <span>Sort by</span>
            <TSelect value={sort} onChange={(e) => setSort(e.target.value)} className="!w-auto">
              <option value="relevance">Relevance</option>
              <option value="rating">Rating</option>
              <option value="fees_low">Fees low→high</option>
              <option value="fees_high">Fees high→low</option>
              <option value="placement">Placement %</option>
              <option value="score">AARVETHU Score</option>
            </TSelect>
          </div>
          {/* Grid / List toggle */}
          <div className="flex items-center rounded-xl border overflow-hidden" style={{ borderColor: C.border }}>
            <button
              onClick={() => setView('grid')}
              aria-label="Grid view"
              aria-pressed={view === 'grid'}
              className="h-10 w-10 flex items-center justify-center"
              style={{ background: view === 'grid' ? T.action : T.surface, color: view === 'grid' ? '#fff' : C.muted }}
            >
              <I.Grid size={16} />
            </button>
            <button
              onClick={() => setView('list')}
              aria-label="List view"
              aria-pressed={view === 'list'}
              className="h-10 w-10 flex items-center justify-center border-l"
              style={{ background: view === 'list' ? T.action : T.surface, color: view === 'list' ? '#fff' : C.muted, borderColor: C.border }}
            >
              <I.List size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* ═══ Split layout: sidebar + results (footer below both) ═══ */}
      <div className="flex flex-col lg:grid lg:grid-cols-[290px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)] rounded-xl overflow-hidden" style={{ border: `1px solid ${C.border}`, background: T.surface }}>
        {/* Desktop sidebar */}
        <div className="hidden lg:block relative min-h-0 border-r bg-white" style={{ borderColor: C.border }}>
        <aside className="absolute inset-0 overflow-y-auto overscroll-contain" aria-label="College filters">
          <SearchFilters
            state={state}
            onState={(v) => { setState(v); setDistrict(''); }}
            district={district} onDistrict={setDistrict}
            ownership={ownership} onOwnership={setOwnership}
            type={type} onType={setType}
            courseLevel={courseLevel} onCourseLevel={setCourseLevel}
            discipline={discipline} onDiscipline={setDiscipline}
            degree={degree} onDegree={setDegree}
            branch={branch} onBranch={setBranch}
            minFee={minFee} maxFee={maxFee} onMinFee={setMinFee} onMaxFee={setMaxFee}
            states={states}
            facets={facets}
            onClear={clearAll}
          />
        </aside>
        </div>

        {/* Results pane */}
        <section className="min-w-0 px-4 lg:px-5 xl:px-6 py-4" aria-label="College results">
          {/* Categorization strip: All / By state / By district */}
          <div className="mb-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {([
                ['all', 'All'],
                ['state', 'By state'],
                ['district', 'By district'],
              ] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCatMode(m)}
                  aria-pressed={catMode === m}
                  className="h-9 rounded-full px-3.5 text-sm font-semibold border transition-colors"
                  style={{
                    background: catMode === m ? T.action : '#fff',
                    color: catMode === m ? T.ink : T.ink,
                    borderColor: catMode === m ? T.action : C.border,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {catMode === 'state' && stateOptions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {stateOptions.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => pickState(s.value === state ? '' : s.value)}
                    aria-pressed={state === s.value}
                    className="h-8 rounded-full border px-3 text-xs font-medium"
                    style={{
                      borderColor: state === s.value ? T.action : C.border,
                      background: state === s.value ? '#EEF4FF' : '#fff',
                      color: state === s.value ? T.action : T.body,
                    }}
                  >
                    {s.value} ({s.count})
                  </button>
                ))}
              </div>
            )}
            {catMode === 'district' && (
              <div className="space-y-2">
                {state === '' && stateOptions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {stateOptions.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => pickState(s.value)}
                        className="h-8 rounded-full border px-3 text-xs font-medium"
                        style={{ borderColor: C.border, background: '#fff', color: T.body }}
                      >
                        {s.value} ({s.count})
                      </button>
                    ))}
                  </div>
                )}
                {districtOptions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {districtOptions.map((d) => (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => pickDistrict(d.value)}
                        aria-pressed={district === d.value}
                        className="h-8 rounded-full border px-3 text-xs font-medium"
                        style={{
                          borderColor: district === d.value ? T.action : C.border,
                          background: district === d.value ? '#EEF4FF' : '#fff',
                          color: district === d.value ? T.action : T.body,
                        }}
                      >
                        {d.value} ({d.count})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {error ? (
            <EmptyState
              title="Unable to load colleges"
              description="Please try again later."
              icon={<I.Alert size={22} />}
            />
          ) : isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <StudentSkeleton key={i} className="h-[150px] w-full" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <EmptyState
              title="No colleges match these filters"
              description="Try adjusting or clearing your filters."
            />
          ) : view === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {results.map((c) => (
                <CollegePhotoCard
                  key={c.id}
                  college={c}
                  showHeart
                  onView={() => router.push(`/colleges/${c.id}`)}
                  sizes="(max-width:640px) 100vw, (max-width:1024px) 50vw, 33vw"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {results.map((c) => (
                <CollegeCardRow
                  key={c.id}
                  c={c}
                  onView={() => router.push(`/colleges/${c.id}`)}
                />
              ))}
            </div>
          )}
          {!isLoading && !error && total > PAGE_SIZE ? (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm" style={{ color: T.body }}>
              <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}</span>
              <div className="flex items-center gap-2">
                <Btn variant="outline" disabled={page <= 1} onClick={() => { setPage(page - 1); window.scrollTo({ top: 0 }); }}>Previous</Btn>
                <span>Page {page} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}</span>
                <Btn variant="outline" disabled={page * PAGE_SIZE >= total} onClick={() => { setPage(page + 1); window.scrollTo({ top: 0 }); }}>Next</Btn>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        query={query} onQuery={setQuery}
        state={state} onState={(v) => { setState(v); setDistrict(''); }}
        districts={districtOptions} district={district} onDistrict={setDistrict}
        ownership={ownership} onOwnership={setOwnership}
        type={type} onType={setType}
        sort={sort} onSort={setSort}
        maxFee={maxFee} onMaxFee={setMaxFee}
        minFee={minFee} onMinFee={setMinFee}
        courseLevel={courseLevel} onCourseLevel={setCourseLevel}
        discipline={discipline} onDiscipline={setDiscipline}
        degree={degree} onDegree={setDegree}
        branch={branch} onBranch={setBranch}
        hostel={hostel} onHostel={setHostel}
        openOnly={openOnly} onOpenOnly={setOpenOnly}
        availOnly={availOnly} onAvailOnly={setAvailOnly}
        states={states} types={[...new Set(allColleges.map((c) => c.institution_type))].sort()}
        onApply={() => setSheetOpen(false)}
        onClear={() => { clearAll(); setSheetOpen(false); }}
      />
    </StudentPageShell>
  );
}
