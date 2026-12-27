// filter-sheet.tsx — bottom-sheet filter drawer for mobile (Phase B).
// Desktop keeps the inline filter row; on <md the filters collapse into a
// "Filters (n)" button that opens this sheet. Removable chips render above
// the results (see search page).
'use client';
import { T, C } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { TInput, TSelect, Btn } from '@/components/ui';
import { DualRange } from '@/components/ui/dual-range';
import { useCourseDefinitions } from '@/hooks/use-course-definitions';

const OWNERSHIP_TYPES = ['Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other'];
const COURSE_LEVELS = ['UG', 'PG', 'Diploma', 'PhD'];
const FEE_MAX = 1000000;

function fmtMoney(n: number): string {
  return '₹' + Number(n).toLocaleString('en-IN');
}

export const FilterSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  query: string;
  onQuery: (v: string) => void;
  state: string;
  onState: (v: string) => void;
  districts?: { value: string; count: number }[];
  district?: string;
  onDistrict?: (v: string) => void;
  ownership: string;
  onOwnership: (v: string) => void;
  type: string;
  onType: (v: string) => void;
  sort: string;
  onSort: (v: string) => void;
  maxFee: number;
  onMaxFee: (v: number) => void;
  minFee?: number;
  onMinFee?: (v: number) => void;
  courseLevel?: string;
  onCourseLevel?: (v: string) => void;
  // Discipline → degree → branch (migrations 086 + 109) — same exact taxonomy
  // selects as the desktop sidebar, so a phone user can reach "Engineering →
  // B.Tech → Computer Science" too. Optional so other callers keep working.
  discipline?: string;
  onDiscipline?: (v: string) => void;
  degree?: string;
  onDegree?: (v: string) => void;
  branch?: string;
  onBranch?: (v: string) => void;
  hostel: boolean;
  onHostel: (v: boolean) => void;
  openOnly: boolean;
  onOpenOnly: (v: boolean) => void;
  availOnly: boolean;
  onAvailOnly: (v: boolean) => void;
  states: string[];
  types: string[];
  onApply: () => void;
  onClear: () => void;
}> = ({
  open, onClose, query, onQuery, state, onState,
  districts = [], district = '', onDistrict, ownership, onOwnership,
  type, onType, sort, onSort, maxFee, onMaxFee, minFee = 0, onMinFee,
  courseLevel = '', onCourseLevel, hostel, onHostel,
  discipline = '', onDiscipline, degree = '', onDegree, branch = '', onBranch,
  openOnly, onOpenOnly, availOnly, onAvailOnly, states, types, onApply, onClear,
}) => {
  // Degree/branch options are read from the platform-owned taxonomy so the phone
  // sheet shows the same values the desktop sidebar and the college console do.
  // The hook is called BEFORE the `if (!open) return null` guard: this component
  // is always mounted (the sheet is a controlled overlay), and a conditional hook
  // would be called on some renders and not others.
  const { data: taxonomy } = useCourseDefinitions();
  const disciplines = [...new Set((taxonomy?.definitions ?? []).filter((d) => d.active).map((d) => d.discipline))]
    .sort((a, b) => a.localeCompare(b));
  const degrees = [...new Set((taxonomy?.definitions ?? [])
    .filter((d) => d.active && (!discipline || d.discipline === discipline))
    .map((d) => d.degree))]
    .sort((a, b) => a.localeCompare(b));
  const branches = [...new Set((taxonomy?.definitions ?? [])
    .filter((d) => d.active && (!degree || d.degree === degree))
    .map((d) => d.branch))].sort((a, b) => a.localeCompare(b));

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden" style={{ background: '#00000066' }} onClick={onClose}>
      <div
        className="absolute bottom-0 inset-x-0 rounded-t-2xl max-h-[85vh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
        style={{ background: T.surface }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle affordance */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1.5 rounded-full" style={{ background: C.border }} />
        </div>
        <div className="sticky top-0 px-5 py-3 border-b flex items-center justify-between" style={{ background: T.surface, borderColor: T.border }}>
          <p className="font-bold text-sm" style={{ color: T.ink }}>
            Filters
          </p>
          <div className="flex items-center gap-2">
            <button className="text-xs font-semibold" style={{ color: C.danger }} onClick={onClear}>
              Clear all
            </button>
            <button onClick={onClose}>
              <I.X size={18} color={T.muted} />
            </button>
          </div>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
              Name, city
            </label>
            <TInput value={query} onChange={(e) => onQuery(e.target.value)} placeholder="Search…" />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
              State
            </label>
            <TSelect value={state} onChange={(e) => onState(e.target.value)}>
              <option value="">All states</option>
              {states.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </TSelect>
          </div>
          {districts.length > 0 && (
            <div>
              <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
                District
              </label>
              <TSelect value={district} onChange={(e) => onDistrict?.(e.target.value)}>
                <option value="">All districts</option>
                {districts.map((d) => (
                  <option key={d.value} value={d.value}>{d.value} ({d.count})</option>
                ))}
              </TSelect>
            </div>
          )}
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
              Fee range (per year): {fmtMoney(minFee)} – {fmtMoney(maxFee)}
            </label>
            <DualRange
              min={0}
              max={FEE_MAX}
              step={50000}
              minVal={Math.min(minFee, maxFee)}
              maxVal={Math.max(minFee, maxFee)}
              onChange={(lo, hi) => {
                onMinFee?.(lo);
                onMaxFee(hi);
              }}
              format={fmtMoney}
              ariaLabels={{ min: 'Minimum fee', max: 'Maximum fee' }}
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
              Ownership
            </label>
            <TSelect value={ownership} onChange={(e) => onOwnership(e.target.value)}>
              <option value="">Any</option>
              {OWNERSHIP_TYPES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </TSelect>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
              Institution type
            </label>
            <TSelect value={type} onChange={(e) => onType(e.target.value)}>
              <option value="">Any</option>
              {types.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </TSelect>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
              Sort
            </label>
            <TSelect value={sort} onChange={(e) => onSort(e.target.value)}>
              <option value="relevance">Relevance</option>
              <option value="rating">Rating</option>
              <option value="fees_low">Fees low→high</option>
              <option value="fees_high">Fees high→low</option>
              <option value="placement">Placement %</option>
              <option value="score">AARVETHU Score</option>
            </TSelect>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
              Course level
            </label>
            <TSelect
              value={courseLevel}
              onChange={(e) => onCourseLevel?.(e.target.value)}
            >
              <option value="">Any level</option>
              {COURSE_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl.toLowerCase()}>{lvl}</option>
              ))}
            </TSelect>
          </div>
          {degrees.length > 0 && (
            <>
              {disciplines.length > 1 && (
                <div>
                  <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
                    Discipline
                  </label>
                  <TSelect
                    value={disciplines.includes(discipline) ? discipline : ''}
                    onChange={(e) => {
                      // Degree and branch below a changed discipline are
                      // meaningless, so clear them rather than combining.
                      if ((e.target.value || '') !== discipline) {
                        onDegree?.('');
                        onBranch?.('');
                      }
                      onDiscipline?.(e.target.value);
                    }}
                  >
                    <option value="">Any discipline</option>
                    {disciplines.map((d) => <option key={d} value={d}>{d}</option>)}
                  </TSelect>
                </div>
              )}
              <div>
                <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
                  Degree
                </label>
                <TSelect
                  value={degrees.includes(degree) ? degree : ''}
                  onChange={(e) => {
                    // A branch from another degree is meaningless once the degree
                    // changes, so clear it rather than combining the two.
                    if ((e.target.value || '') !== degree) onBranch?.('');
                    onDegree?.(e.target.value);
                  }}
                >
                  <option value="">Any degree</option>
                  {degrees.map((d) => <option key={d} value={d}>{d}</option>)}
                </TSelect>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1" style={{ color: T.body }}>
                  Course{degree ? ` under ${degree}` : ''}
                </label>
                <TSelect
                  value={branches.includes(branch) ? branch : ''}
                  onChange={(e) => onBranch?.(e.target.value)}
                >
                  <option value="">Any course</option>
                  {branches.map((b) => <option key={b} value={b}>{b}</option>)}
                </TSelect>
              </div>
            </>
          )}
          <div className="flex flex-col gap-2 text-sm">
            {[
              { label: 'Hostel available', val: hostel, set: onHostel },
              { label: 'Admission open', val: openOnly, set: onOpenOnly },
              { label: 'Seats available', val: availOnly, set: onAvailOnly },
            ].map(({ label, val, set }) => (
              <label key={label} className="flex items-center gap-2" style={{ color: T.ink }}>
                <input type="checkbox" checked={val} onChange={(e) => set(e.target.checked)} />
                {label}
              </label>
            ))}
          </div>
        </div>

        {/* Sticky footer with the primary action */}
        <div className="sticky bottom-0 px-5 py-4 border-t" style={{ background: T.surface, borderColor: T.border }}>
          <Btn tone="trust" full onClick={onApply}>
            Apply filters
          </Btn>
        </div>
      </div>
    </div>
  );
};
