 // Search page — AARVETHU design system (Phase A/B).
 // Filters collapse into a "Filters (n)" button + bottom sheet on mobile;
 // desktop keeps an inline row. Removable filter chips render above results.
 // Student-gated per the locked route-gating decision.
 'use client';
 import { useState, useMemo, Suspense } from 'react';
 import { useRouter, useSearchParams } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
 import { I } from '@/components/ui/icons';
 import { TInput, TSelect, Btn, EmptyState } from '@/components/ui';
 import { FilterSheet } from '@/components/filter-sheet';
 import { useColleges } from '@/hooks/use-colleges';
 import { CollegeCardRow } from '@/components/college-card';
 import { RoleGate } from '@/components/need-login';
 import { useAuth } from '@/lib/auth-context';
 
 function fmtMoney(n: number | null | undefined): string {
   if (n === null || n === undefined) return '—';
   return '₹' + Number(n).toLocaleString('en-IN');
 }
 
 const OWNERSHIP_TYPES = ['Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other'];
 
 function SearchBody() {
   const router = useRouter();
   const { user } = useAuth();
   const isStudent = user?.role === 'student';
   const sp = useSearchParams();
   const [query, setQuery] = useState(sp.get('query') ?? '');
   const [state, setState] = useState(sp.get('state') ?? '');
   const [ownership, setOwnership] = useState('');
   const [type, setType] = useState('');
   const [sort, setSort] = useState('relevance');
   const [maxFee, setMaxFee] = useState(300000);
   const [hostel, setHostel] = useState(false);
   const [openOnly, setOpenOnly] = useState(false);
   const [availOnly, setAvailOnly] = useState(false);
   const [sheetOpen, setSheetOpen] = useState(false);
 
   const { data: allData } = useColleges({ limit: 100 });
   const allColleges = allData?.colleges ?? [];
 
   const states = useMemo(
     () => [...new Set(allColleges.map((c) => c.state))].sort(),
     [allColleges],
   );
   const types = useMemo(
     () => [...new Set(allColleges.map((c) => c.institution_type))].sort(),
     [allColleges],
   );
 
   const filters = {
     query: query || undefined,
     state: state || undefined,
     ownership: ownership || undefined,
     institutionType: type || undefined,
     sort: sort || undefined,
     maxFee: maxFee < 300000 ? maxFee : undefined,
     hostel: hostel || undefined,
     openOnly: openOnly || undefined,
     availOnly: availOnly || undefined,
     limit: 100,
   };
   const { data, isLoading, error } = useColleges(filters);
   const results = data?.colleges ?? [];
 
   const activeCount =
     (query ? 1 : 0) +
     (state ? 1 : 0) +
     (ownership ? 1 : 0) +
     (type ? 1 : 0) +
     (maxFee < 300000 ? 1 : 0) +
     (hostel ? 1 : 0) +
     (openOnly ? 1 : 0) +
     (availOnly ? 1 : 0);
 
   const chips: { label: string; clear: () => void }[] = [];
   if (query) chips.push({ label: `Name: ${query}`, clear: () => setQuery('') });
   if (state) chips.push({ label: state, clear: () => setState('') });
   if (ownership) chips.push({ label: ownership, clear: () => setOwnership('') });
   if (type) chips.push({ label: type, clear: () => setType('') });
   if (maxFee < 300000) chips.push({ label: `Max fee ${fmtMoney(maxFee)}`, clear: () => setMaxFee(300000) });
   if (hostel) chips.push({ label: 'Hostel available', clear: () => setHostel(false) });
   if (openOnly) chips.push({ label: 'Admission open', clear: () => setOpenOnly(false) });
   if (availOnly) chips.push({ label: 'Seats available', clear: () => setAvailOnly(false) });
 
   const clearAll = () => {
     setQuery(''); setState(''); setOwnership(''); setType('');
     setMaxFee(300000); setHostel(false); setOpenOnly(false); setAvailOnly(false);
   };
 
   const filterRow = (
     <div className="grid md:grid-cols-6 gap-2 mb-3">
       <TInput
         value={query}
         onChange={(e) => setQuery(e.target.value)}
         placeholder="Name, city…"
         className="md:col-span-2"
       />
       <TSelect value={state} onChange={(e) => setState(e.target.value)}>
         <option value="">All states</option>
         {states.map((s) => (
           <option key={s} value={s}>{s}</option>
         ))}
       </TSelect>
       <TSelect value={ownership} onChange={(e) => setOwnership(e.target.value)}>
         <option value="">Ownership</option>
         {OWNERSHIP_TYPES.map((s) => (
           <option key={s} value={s}>{s}</option>
         ))}
       </TSelect>
       <TSelect value={type} onChange={(e) => setType(e.target.value)}>
         <option value="">Institution type</option>
         {types.map((s) => (
           <option key={s} value={s}>{s}</option>
         ))}
       </TSelect>
       <TSelect value={sort} onChange={(e) => setSort(e.target.value)}>
         <option value="relevance">Sort: Relevance</option>
         <option value="rating">Sort: Rating</option>
         <option value="fees_low">Sort: Fees low→high</option>
         <option value="fees_high">Sort: Fees high→low</option>
         <option value="placement">Sort: Placement %</option>
         <option value="score">Sort: AARVETHU Score</option>
       </TSelect>
     </div>
   );
 
   return (
     <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 py-8">
       <button
         onClick={() => router.push('/dashboard')}
         className="flex items-center gap-1 text-xs font-medium mb-4"
         style={{ color: T.body }}
       >
         <I.ArrowL size={13} />
         Back to dashboard
       </button>
 
       <h1 className="text-2xl font-bold mb-4" style={{ color: T.ink }}>
         Search colleges
       </h1>
 
       {/* Desktop inline filter row */}
       <div className="hidden md:block">{filterRow}</div>
 
       {/* Mobile: Filters button */}
       <div className="md:hidden mb-3">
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
 
       {/* Filter options row (desktop) */}
       <div className="hidden md:flex items-center gap-4 mb-6 flex-wrap text-sm">
         <label className="flex items-center gap-2">
           <input type="checkbox" checked={hostel} onChange={(e) => setHostel(e.target.checked)} />
           Hostel available
         </label>
         <label className="flex items-center gap-2">
           <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
           Admission open
         </label>
         <label className="flex items-center gap-2">
           <input type="checkbox" checked={availOnly} onChange={(e) => setAvailOnly(e.target.checked)} />
           Seats available
         </label>
         <label className="flex items-center gap-2">
           Max fees: {fmtMoney(maxFee)}
           <input
             type="range"
             min={30000}
             max={300000}
             step={5000}
             value={maxFee}
             onChange={(e) => setMaxFee(Number(e.target.value))}
           />
         </label>
         <span className="text-xs" style={{ color: C.muted }}>
           {isLoading ? 'Loading…' : `${results.length} colleges found`}
         </span>
       </div>
 
       {/* Mobile result count */}
       <p className="md:hidden text-xs mb-3" style={{ color: C.muted }}>
         {isLoading ? 'Loading…' : `${results.length} colleges found`}
       </p>
 
       {/* Removable filter chips */}
       {chips.length > 0 && (
         <div className="flex flex-wrap gap-2 mb-4">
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
 
       {/* Results grid */}
       {error ? (
         <EmptyState
           title="Unable to load colleges"
           description="Please try again later."
           icon={<I.Alert size={22} />}
         />
       ) : results.length === 0 && !isLoading ? (
         <EmptyState
           title="No colleges match these filters"
           description="Try adjusting or clearing your filters."
         />
       ) : (
         <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
           {results.map((c) => (
             <CollegeCardRow
               key={c.id}
               c={c}
               onView={() => router.push(`/colleges/${c.id}`)}
               showActions={isStudent}
             />
           ))}
         </div>
       )}
 
       <FilterSheet
         open={sheetOpen}
         onClose={() => setSheetOpen(false)}
         query={query} onQuery={setQuery}
         state={state} onState={setState}
         ownership={ownership} onOwnership={setOwnership}
         type={type} onType={setType}
         sort={sort} onSort={setSort}
         maxFee={maxFee} onMaxFee={setMaxFee}
         hostel={hostel} onHostel={setHostel}
         openOnly={openOnly} onOpenOnly={setOpenOnly}
         availOnly={availOnly} onAvailOnly={setAvailOnly}
         states={states} types={types}
         onApply={() => setSheetOpen(false)}
         onClear={() => { clearAll(); setSheetOpen(false); }}
       />
     </div>
   );
 }
 
 export default function SearchPage() {
   return (
     <RoleGate role="student">
       <Suspense fallback={null}>
         <SearchBody />
       </Suspense>
     </RoleGate>
   );
 }

(End of file - total 272 lines)