// filter-sheet.tsx — bottom-sheet filter drawer for mobile (Phase B).
// Desktop keeps the inline filter row; on <md the filters collapse into a
// "Filters (n)" button that opens this sheet. Removable chips render above
// the results (see search page).
'use client';
import { T, C } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { TInput, TSelect, Btn } from '@/components/ui';

const OWNERSHIP_TYPES = ['Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other'];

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
  ownership: string;
  onOwnership: (v: string) => void;
  type: string;
  onType: (v: string) => void;
  sort: string;
  onSort: (v: string) => void;
  maxFee: number;
  onMaxFee: (v: number) => void;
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
  open, onClose, query, onQuery, state, onState, ownership, onOwnership,
  type, onType, sort, onSort, maxFee, onMaxFee, hostel, onHostel,
  openOnly, onOpenOnly, availOnly, onAvailOnly, states, types, onApply, onClear,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 md:hidden" style={{ background: '#00000066' }} onClick={onClose}>
      <div
        className="absolute bottom-0 inset-x-0 rounded-t-2xl max-h-[85vh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
        style={{ background: T.surface }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 px-5 py-4 border-b flex items-center justify-between" style={{ background: T.surface, borderColor: T.border }}>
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
              Max fees: {fmtMoney(maxFee)}
            </label>
            <input
              type="range"
              min={30000}
              max={300000}
              step={5000}
              value={maxFee}
              onChange={(e) => onMaxFee(Number(e.target.value))}
              className="w-full"
            />
          </div>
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
          <Btn tone="trust" full onClick={onApply}>
            Apply filters
          </Btn>
        </div>
      </div>
    </div>
  );
};
