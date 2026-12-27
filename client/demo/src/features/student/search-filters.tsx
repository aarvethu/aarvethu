// features/student/search-filters.tsx — desktop filter sidebar for the student
// search page (redesign §6.1f). Mirrors the image's five groups verbatim:
//
//   Location         → real states from the verified set (select)
//   Fee range        → DualRange (₹0 ↔ ₹10,00,000+) → minFee/maxFee
//   Institution type → OWNERSHIP_TYPES enum labels (single-select radio-like),
//                      counts from GET /colleges/facets (migration 030)
//   Course level     → UG/PG/Diploma/PhD, counts from /colleges/facets
//   Degree + Branch  → the platform-owned course taxonomy (migration 086),
//                      counts from /colleges/facets
//   Popular streams  → institution-type buckets with icons, counts from
//                      GET /colleges/categories (real, §6.1c)
//
// All counts are REAL (AGENTS.md §3.4). Course level, degree and branch are exact
// matches against catalog.course_definitions, and the counts come from the same
// column — so a badge can never disagree with what the click returns. That was
// impossible before 086: the counts were derived from a regex over college-typed
// `degree` text while the filter matched a different expression, which is how a
// student ended up with "PG · 0" above colleges the PG filter returned.
'use client';
import { useMemo, useState } from 'react';
import { T, C } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { TSelect } from '@/components/ui';
import { DualRange } from '@/components/ui/dual-range';
import { OWNERSHIP_TYPES } from '@/lib/india';
import { categoryVisual, categoryDisplayName } from '@/lib/category-icons';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import type { SearchFacets, SearchFacetCount } from '@/hooks/use-search-facets';
import type { CategoryCount } from '@/hooks/use-college-categories';
import { useCourseDefinitions } from '@/hooks/use-course-definitions';

export const COURSE_LEVELS = ['UG', 'PG', 'Diploma', 'PhD'] as const;
export const FEE_MAX = 1000000;
export const FEE_STEP = 50000;

// Map the image's "Institution type" enum labels to their normalized DB
// ownership value (mirrors server normalizeOwnership in catalog/handler.go) so
// the displayed count matches what the /colleges filter actually returns.
export function ownershipDbValue(label: string): string {
  if (label === 'Deemed University') return 'Deemed';
  if (label === 'Autonomous') return 'Autonomous College';
  return label;
}

function countFor(list: SearchFacetCount[] | undefined, value: string): number {
  return list?.find((c) => c.value.toLowerCase() === value.toLowerCase())?.count ?? 0;
}

function fmtMoney(n: number): string {
  if (n >= FEE_MAX) return '₹10,00,000+';
  return '₹' + Number(n).toLocaleString('en-IN');
}

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-sm font-bold mb-2" style={{ color: T.ink }}>{children}</p>
);

// Single-select "checkbox" row (radio-like per D3 — the backend filters are
// single-valued). Shows a real count when provided.
const FilterRow: React.FC<{
  label: string;
  active: boolean;
  count?: number;
  onClick: () => void;
}> = ({ label, active, count, onClick }) => (
  <label
    className="relative flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer select-none"
    style={active ? { background: `${T.trust}12` } : undefined}
  >
    <span className="flex items-center gap-2 text-sm" style={{ color: active ? T.trust : T.body }}>
      <span
        className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
        style={{
          borderColor: active ? T.trust : C.border,
          background: active ? T.trust : 'transparent',
        }}
      >
        {active && <I.Check size={11} color="#fff" />}
      </span>
      <span className={active ? 'font-semibold' : ''}>{label}</span>
    </span>
    {typeof count === 'number' && (
      <span className="text-xs tabular-nums" style={{ color: active ? T.trust : C.muted }}>{count}</span>
    )}
    {/* The real input spans the whole row (visually hidden, still clickable and
        keyboard-focusable) so the custom checkbox is fully accessible. */}
    <input
      type="checkbox"
      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      checked={active}
      onChange={onClick}
      aria-label={label}
    />
  </label>
);

export const SearchFilters: React.FC<{
  state: string;
  onState: (v: string) => void;
  district: string;
  onDistrict: (v: string) => void;
  ownership: string;
  onOwnership: (v: string) => void;
  type: string;
  onType: (v: string) => void;
  courseLevel: string;
  onCourseLevel: (v: string) => void;
  discipline: string;
  onDiscipline: (v: string) => void;
  degree: string;
  onDegree: (v: string) => void;
  branch: string;
  onBranch: (v: string) => void;
  minFee: number;
  maxFee: number;
  onMinFee: (v: number) => void;
  onMaxFee: (v: number) => void;
  states: string[];
  facets?: SearchFacets;
  onClear: () => void;
}> = ({
  state, onState, district, onDistrict, ownership, onOwnership, type, onType,
  courseLevel, onCourseLevel, discipline, onDiscipline, degree, onDegree, branch, onBranch,
  minFee, maxFee, onMinFee, onMaxFee,
  states, facets, onClear,
}) => {
  const { data: categories } = useCollegeCategories();
  const streams: CategoryCount[] = categories ?? [];
  const [showAllStreams, setShowAllStreams] = useState(false);
  const visibleStreams = showAllStreams ? streams : streams.slice(0, 4);
  const hasMoreStreams = streams.length > 4;
  // If a deep-linked institution type is hidden behind "Show more", auto-expand.
  const deepLinkHidden = type !== '' && !visibleStreams.some((s) => (s.slug ?? s.category) === type);

  // Degree/branch options come from the taxonomy, not from the counts: the
  // facet list only contains values some verified college currently offers, so a
  // degree with zero results would be missing from it entirely — and a student
  // must be able to still SEE that a degree exists (with a real 0) if they got
  // there from a stale deep link. The taxonomy is the source of options; the
  // facet counts annotate them.
  const { data: taxonomy } = useCourseDefinitions();
  const disciplines = useMemo(() => {
    const list = taxonomy?.definitions.filter((d) => d.active) ?? [];
    return [...new Set(list.map((d) => d.discipline).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }, [taxonomy]);
  const degrees = useMemo(() => {
    const list = (taxonomy?.definitions ?? []).filter(
      (d) => d.active && (!discipline || d.discipline === discipline),
    );
    return [...new Set(list.map((d) => d.degree))].sort((a, b) => a.localeCompare(b));
  }, [taxonomy, discipline]);
  const branches = useMemo(() => {
    const list = (taxonomy?.definitions ?? []).filter(
      (d) => d.active && (!degree || d.degree === degree),
    );
    return [...new Set(list.map((d) => d.branch))].sort((a, b) => a.localeCompare(b));
  }, [taxonomy, degree]);

  // Changing a parent step invalidates its children: a new discipline clears the
  // degree and branch; a new degree clears the branch. Otherwise the sidebar
  // would silently combine "Engineering & Technology" with "B.Com".
  const pickDiscipline = (next: string) => {
    if (next !== discipline) {
      onDegree('');
      onBranch('');
    }
    onDiscipline(next);
  };
  const pickDegree = (next: string) => {
    if (next !== degree) onBranch('');
    onDegree(next);
  };

  return (
    <div className="p-4 pb-8 bg-white rounded-xl" style={{ border: `1px solid ${C.border}` }}>
      <div className="flex items-center justify-between mb-4">
        <p className="font-bold" style={{ color: T.ink }}>Filters</p>
        <button className="text-xs font-semibold" style={{ color: T.trust }} onClick={onClear}>
          Clear all
        </button>
      </div>

      <div className="space-y-6">
        {/* Location */}
        <div>
          <SectionLabel>Location</SectionLabel>
          <TSelect value={state} onChange={(e) => onState(e.target.value)} aria-label="Search city or state">
            <option value="">All states</option>
            {states.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </TSelect>
          <div className="mt-2">
            <TSelect
              value={facets?.districts?.some((d) => d.value === district) ? district : ''}
              onChange={(e) => onDistrict(e.target.value)}
              aria-label="Filter by district"
            >
              <option value="">All districts</option>
              {facets?.districts?.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.value} ({d.count})
                </option>
              ))}
            </TSelect>
          </div>
        </div>

        {/* Fee range */}
        <div>
          <SectionLabel>Fee range (per year)</SectionLabel>
          <DualRange
            min={0}
            max={FEE_MAX}
            step={FEE_STEP}
            minVal={Math.min(minFee, maxFee)}
            maxVal={Math.max(minFee, maxFee)}
            onChange={(lo, hi) => {
              onMinFee(lo);
              onMaxFee(hi);
            }}
            format={fmtMoney}
            ariaLabels={{ min: 'Minimum fee', max: 'Maximum fee' }}
          />
        </div>

        {/* Institution type (ownership) */}
        <div>
          <SectionLabel>Institution type</SectionLabel>
          <div className="space-y-0.5">
            {OWNERSHIP_TYPES.map((label) => {
              const db = ownershipDbValue(label);
              const count = countFor(facets?.ownership, db);
              return (
                <FilterRow
                  key={label}
                  label={label}
                  active={ownership === db}
                  count={count}
                  onClick={() => onOwnership(ownership === db ? '' : db)}
                />
              );
            })}
          </div>
        </div>

        {/* Course level */}
        <div>
          <SectionLabel>Course level</SectionLabel>
          <div className="space-y-0.5">
            {COURSE_LEVELS.map((lvl) => {
              const key = lvl.toLowerCase();
              return (
                <FilterRow
                  key={lvl}
                  label={lvl}
                  active={courseLevel === key}
                  count={countFor(facets?.course_level, key)}
                  onClick={() => onCourseLevel(courseLevel === key ? '' : key)}
                />
              );
            })}
          </div>
        </div>

        {/* Degree + branch (migration 086). Selects rather than long checkbox
            lists: the taxonomy is meant to stay small enough to read, and a
            checkbox list of 40 branches would bury the filters above it. The
            count next to each option is the real verified-college count for that
            exact value. */}
        {disciplines.length > 0 && (
          <div>
            <SectionLabel>Discipline</SectionLabel>
            <TSelect
              value={disciplines.includes(discipline) ? discipline : ''}
              onChange={(e) => pickDiscipline(e.target.value)}
              aria-label="Filter by discipline"
            >
              <option value="">All disciplines</option>
              {disciplines.map((d) => (
                <option key={d} value={d}>
                  {d} ({countFor(facets?.discipline, d)})
                </option>
              ))}
            </TSelect>
          </div>
        )}

        {degrees.length > 0 && (
          <div>
            <SectionLabel>Degree</SectionLabel>
            <TSelect
              value={degrees.includes(degree) ? degree : ''}
              onChange={(e) => pickDegree(e.target.value)}
              aria-label="Filter by degree"
            >
              <option value="">All degrees</option>
              {degrees.map((d) => (
                <option key={d} value={d}>
                  {d} ({countFor(facets?.degree, d)})
                </option>
              ))}
            </TSelect>
          </div>
        )}

        {branches.length > 0 && (
          <div>
            <SectionLabel>Course{degree ? ` under ${degree}` : ''}</SectionLabel>
            <TSelect
              value={branches.includes(branch) ? branch : ''}
              onChange={(e) => onBranch(e.target.value)}
              aria-label="Filter by course"
            >
              <option value="">All courses</option>
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b} ({countFor(facets?.branch, b)})
                </option>
              ))}
            </TSelect>
          </div>
        )}

        {/* Popular streams (institution type) */}
        {streams.length > 0 && (
          <div>
            <SectionLabel>Popular streams</SectionLabel>
            <div className="space-y-0.5">
              {(deepLinkHidden ? streams : visibleStreams).map((s) => {
                const value = s.slug ?? s.category;
                const vis = categoryVisual(s.category, s.icon, s.color);
                const active = type === value;
                const Icon = vis.Icon;
                return (
                  <label
                    key={value}
                    className="relative flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer select-none"
                    style={active ? { background: `${T.trust}12` } : undefined}
                  >
                    <span className="flex items-center gap-2 text-sm min-w-0" style={{ color: active ? T.trust : T.body }}>
                      <Icon size={14} color={vis.color} className="shrink-0" />
                      <span className={`truncate ${active ? 'font-semibold' : ''}`}>{categoryDisplayName(s.category)}</span>
                    </span>
                    <span className="text-xs tabular-nums shrink-0" style={{ color: active ? T.trust : C.muted }}>{s.count}</span>
                    <input
                      type="checkbox"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      checked={active}
                      onChange={() => onType(active ? '' : value)}
                      aria-label={categoryDisplayName(s.category)}
                    />
                  </label>
                );
              })}
            </div>
            {hasMoreStreams && !deepLinkHidden && (
              <button
                onClick={() => setShowAllStreams((v) => !v)}
                className="text-xs font-semibold mt-2 flex items-center gap-1"
                style={{ color: T.trust }}
              >
                {showAllStreams ? 'Show less' : 'Show more'}
                <I.ChevronDown size={12} style={{ transform: showAllStreams ? 'rotate(180deg)' : 'none' }} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
