 // cutoff-predictor/page.tsx — Cutoff Predictor (student shell sidebar item).
 // Honest version: there is NO historical cutoff dataset in the schema (college
 // cutoff is free-text, e.g. "JEE Main percentile 82+"), so a statistical
 // predictor would be fabricated data = a mock. Instead this page compares the
 // student's score against the college's PUBLISHED cutoff text (real data via
 // GET /colleges/cutoffs, migration 027). Where the published text parses to a
 // numeric threshold, a real above/below verdict is shown and labelled
 // "indicative"; unparseable text is shown verbatim with no invented verdict.
 'use client';
 import { useMemo, useState } from 'react';
 import { useAuth } from '@/lib/auth-context';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, Pill, EmptyState, Skeleton } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { useCollegeCutoffs } from '@/features/catalog/hooks';
 import { useStudentProfile } from '@/features/student/hooks';
 
 // Extract a numeric threshold like "82", "82+", "≥ 75", "60%".
 function parseThreshold(text: string): number | null {
   if (!text) return null;
   const m = text.match(/(\d+(?:\.\d+)?)/);
   if (!m) return null;
   return parseFloat(m[1]);
 }
 
 // Does this cutoff represent a percentile/score scale (vs. rank)?
 function isScoreBased(text: string): boolean {
   return /percentile|score|%|\bmark\b|aggregate/i.test(text);
 }
 
 function CutoffPredictorBody() {
   const { user } = useAuth();
   const { data: cutoffsData, isLoading } = useCollegeCutoffs();
   const { data: profileData } = useStudentProfile();
 
   const cutoffs = cutoffsData?.cutoffs || [];
   const twelfth = profileData?.profile.academic?.twelfth;
   const prefilledScore = profileData?.profile.academic?.marks;
 
   const [exam, setExam] = useState('');
   const [score, setScore] = useState('');
   const [checked, setChecked] = useState(false);
 
   // Real distinct entrance exams from the cutoff data.
   const exams = useMemo(
     () => Array.from(new Set(cutoffs.map((c) => c.entrance_exam).filter(Boolean))).sort(),
     [cutoffs],
   );
 
   const results = useMemo(() => {
     if (!checked || !exam) return [];
     const numeric = parseFloat(score);
     const list = cutoffs.filter((c) => c.entrance_exam === exam);
     return list.map((c) => {
       const threshold = parseThreshold(c.cutoff);
       const scoreBased = isScoreBased(c.cutoff);
       let verdict: 'above' | 'below' | 'unclear' = 'unclear';
       if (numeric && Number.isFinite(numeric) && threshold !== null) {
         verdict = numeric >= threshold ? 'above' : 'below';
       }
       return { c, threshold, scoreBased, verdict };
     });
   }, [cutoffs, exam, score, checked]);
 
   return (
     <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 py-8">
       <h1 className="text-2xl font-bold" style={{ color: T.ink }}>
         Cutoff Predictor
       </h1>
       <p className="text-sm mt-1 mb-6 max-w-2xl" style={{ color: C.body }}>
         Compare your score against colleges&apos; <strong>published</strong> cutoffs.
         Any match is indicative only — the data comes from what colleges publish,
         not a statistical model.
       </p>
 
       {/* Input card */}
       <Card className="p-5 mb-6">
         <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
           <div>
             <label className="text-xs font-semibold block mb-1.5" style={{ color: T.body }}>
               Entrance exam
             </label>
             <select
               value={exam}
               onChange={(e) => { setExam(e.target.value); setChecked(false); }}
               className="w-full rounded-xl px-3 py-2.5 text-sm border"
               style={{ borderColor: T.border, color: T.ink, background: T.surface }}
             >
               <option value="">Select exam…</option>
               {exams.map((e) => (
                 <option key={e} value={e}>{e}</option>
               ))}
             </select>
           </div>
           <div>
             <label className="text-xs font-semibold block mb-1.5" style={{ color: T.body }}>
               Your score / percentile
             </label>
             <input
               type="number"
               inputMode="decimal"
               value={score}
               onChange={(e) => { setScore(e.target.value); setChecked(false); }}
               placeholder={prefilledScore ? `Prefilled: ${prefilledScore}` : twelfth ? 'e.g. 82' : 'e.g. 82'}
               className="w-full rounded-xl px-3 py-2.5 text-sm border"
               style={{ borderColor: T.border, color: T.ink, background: T.surface }}
             />
           </div>
           <div className="flex items-end">
             <Btn tone="action" className="w-full" onClick={() => setChecked(true)} disabled={!exam}>
               Check cutoffs
             </Btn>
           </div>
         </div>
         {twelfth && (
           <p className="text-xs mt-3" style={{ color: C.muted }}>
             Your 12th result: {twelfth}
             {prefilledScore ? ` · saved score: ${prefilledScore}` : ''}
           </p>
         )}
       </Card>
 
       {/* Results */}
       {isLoading ? (
         <div className="space-y-3">
           {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 w-full" />)}
         </div>
       ) : results.length ? (
         <div className="space-y-3">
           <p className="text-sm font-semibold" style={{ color: T.ink }}>
             {results.length} college{results.length > 1 ? 's' : ''} accept {exam}
           </p>
           {results.map(({ c, threshold, scoreBased, verdict }) => (
             <Card key={c.college_id} className="p-4 flex items-start justify-between gap-3">
               <div className="min-w-0">
                 <p className="font-semibold text-sm" style={{ color: T.ink }}>{c.name}</p>
                 <p className="text-xs" style={{ color: C.body }}>
                   {c.city}, {c.state}
                 </p>
                 {c.cutoff ? (
                   <p className="text-xs mt-2" style={{ color: C.body }}>
                     Published cutoff: <span style={{ color: T.ink }}>{c.cutoff}</span>
                     {c.merit_criteria ? ` · ${c.merit_criteria}` : ''}
                   </p>
                 ) : (
                   <p className="text-xs mt-2" style={{ color: C.muted }}>
                     No published cutoff text.
                   </p>
                 )}
                 {verdict === 'unclear' && c.cutoff && (
                   <p className="text-[11px] mt-1" style={{ color: C.muted }}>
                     Indicative — this cutoff is not a simple score threshold, so no
                     verdict is shown. Refer to the college&apos;s published text.
                   </p>
                 )}
               </div>
               {verdict !== 'unclear' && (
                 <Pill color={verdict === 'above' ? T.growth : C.danger}>
                   {verdict === 'above' ? 'Likely above' : 'Below cutoff'}
                 </Pill>
               )}
             </Card>
           ))}
           <p className="text-xs" style={{ color: C.muted }}>
             Results are indicative, based on college-published cutoff text only.
           </p>
         </div>
       ) : checked ? (
         <EmptyState
           title="No matching colleges"
           description="No college in our directory publishes a cutoff for that exam, or none matched your input."
           icon={<I.TrendingUp size={22} />}
         />
       ) : (
         <EmptyState
           title="Pick an exam and enter your score"
           description="We'll compare it against published cutoffs for colleges accepting that exam."
           icon={<I.TrendingUp size={22} />}
         />
       )}
     </div>
   );
 }
 
 export default function CutoffPredictorPage() {
   return (
     <RoleGate role="student">
       <CutoffPredictorBody />
     </RoleGate>
   );
 }

(End of file - total 192 lines)