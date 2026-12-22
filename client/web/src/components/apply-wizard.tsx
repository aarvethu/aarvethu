 // Apply flow — ported from reference ApplyFlow (lines 1087–1160).
 // 5-step wizard: Course / Eligibility / Details / Fee / Review.
 // Adapted to the real API: the application is created (POST /applications) and
 // application fee paid at step 3's Pay action; step 4's
 // Confirm & Submit clears the draft and navigates to My Applications.
 // Draft autosave (POST /applications/draft) mirrors reference L1108–1110.
 'use client';
 import { useEffect, useState } from 'react';
 import { useRouter, useSearchParams } from 'next/navigation';
 import { T, C } from '@/lib/tokens';
  import { Btn, Field, TInput, DemoTag } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { useAuth } from '@/lib/auth-context';
 import { useToast } from '@/lib/toast-context';
 import { useCollegeDetail } from '@/hooks/use-college-detail';
 import { useStudentProfile } from '@/features/student/hooks';
  import {
    useApplications,
    useSaveDraft,
    useEligibilityCheck,
    type EligibilityCheckResult,
  } from '@/features/admissions/hooks';
 import { api } from '@/lib/api-client';
 import { fmtMoney, maskMobile, validPct, MAX_COLLEGE_APPLICATION_FEE } from '@/lib/admissions-constants';
 import { StudentPageShell } from '@/components/ui/student-page-shell';
 import { StudentCard } from '@/components/ui/student-card';
 import { StudentSkeleton } from '@/components/ui/student-feedback';
 
 const STEPS = ['Course', 'Eligibility', 'Your details', 'Application fee', 'Review & finish'];
 
 interface DraftData {
    courseId?: string;
    step?: number;
    eligibilityChecked?: boolean;
   payDone?: boolean;
   tenthPct?: string;
   twelfthPct?: string;
   tenthYear?: string;
   twelfthYear?: string;
   confirmAccuracy?: boolean;
 }

 export interface ApplyWizardAdapter {
   student: { name?: string; email?: string; mobile?: string };
   collegeId: string;
   initialCourseId?: string;
   profile?: {
     personal?: { dob?: string };
     academic?: { tenth?: string; twelfth?: string; tenth_year?: string; twelfth_year?: string; marks?: string };
   };
   embedded?: boolean;
   loadDraft?: (collegeId: string, courseId: string) => Promise<DraftData & { id?: string; form_data?: DraftData }>;
   saveDraft: (input: { collegeId: string; courseId: string; step: number; data: DraftData }) => Promise<{ id: string }>;
   checkEligibility: (input: { collegeId: string; courseId: string }) => Promise<EligibilityCheckResult>;
   submit: (input: { draftId: string; collegeId: string; courseId: string; data: DraftData }) => Promise<{ application_id: string; app_number: string }>;
   onSubmitted?: (application: { application_id: string; app_number: string }) => void;
   onBack?: () => void;
   // draftOnly (V4.0 Batch 1): the guide assist workspace may fill and persist a
   // draft, but submission, payment, acceptance and cancellation stay with the
   // student. The final action is rendered disabled with that reason.
   draftOnly?: boolean;
 }

 export function ApplyWizard({ adapter }: { adapter?: ApplyWizardAdapter }) {
   const router = useRouter();
   const params = useSearchParams();
   const { user } = useAuth();
   const { notify } = useToast();
 
   const collegeId = adapter?.collegeId || params?.get('collegeId') || '';
   const initialCourseId = adapter?.initialCourseId || params?.get('courseId') || '';
   const resume = !adapter && params?.get('resume') === 'true';
 
   const { data: college, isLoading: collegeLoading } = useCollegeDetail(collegeId);
   const { data: profileData } = useStudentProfile(!adapter);
   const { data: appsData } = useApplications(!adapter);
   const saveDraft = useSaveDraft();
    const eligCheck = useEligibilityCheck();
 
   const profile = adapter?.profile || profileData?.profile;
 
   // Load draft for this college+course.
   const [draftLoaded, setDraftLoaded] = useState(false);
   const [draft, setDraft] = useState<DraftData>({});
   const [draftId, setDraftId] = useState('');
 
   useEffect(() => {
     if (draftLoaded || !collegeId) return;
     (async () => {
       try {
         const params2 = new URLSearchParams({ college_id: collegeId });
         if (initialCourseId) params2.set('course_id', initialCourseId);
         const d = adapter?.loadDraft
           ? await adapter.loadDraft(collegeId, initialCourseId)
           : await api<DraftData & { id?: string; form_data?: DraftData }>(
               `/applications/draft?${params2.toString()}`,
             );
         const data = d.form_data || d;
         if (d.id) setDraftId(d.id);
         if (data && (data.step !== undefined || data.courseId)) {
           setDraft(data);
         }
       } catch {
         // No draft — start fresh.
       } finally {
         setDraftLoaded(true);
       }
     })();
   }, [adapter, collegeId, initialCourseId, draftLoaded]);
 
   // ─── Wizard state (restored from draft or profile, reference L1092–1106) ───
   const activeCourses = (college?.courses || []).filter((co) => !co.archived);
   const [step, setStep] = useState(resume ? 3 : 0);
   // Primitive 9 — slide direction. Forward enters from the right, Back from the
   // left, so the wizard reads as moving through a space instead of swapping
   // panels. `key={step}` on the card below remounts it, which is what replays
   // the `.aur-slide-*` animation on each step change.
   const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
   const [courseId, setCourseId] = useState(
     initialCourseId || activeCourses[0]?.id || '',
   );
   const [eligibilityChecked, setEligibilityChecked] = useState(false);
   const [eligibilityResult, setEligibilityResult] = useState<EligibilityCheckResult | null>(null);
    const [eligibilityError, setEligibilityError] = useState<string | null>(null);
   const [payDone, setPayDone] = useState(!!adapter);
   const [payConsent, setPayConsent] = useState(false);
   const [confirmAccuracy, setConfirmAccuracy] = useState(false);
   const [processing, setProcessing] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [eligibilityPending, setEligibilityPending] = useState(false);
 
   const [tenthPct, setTenthPct] = useState('');
   const [twelfthPct, setTwelfthPct] = useState('');
   const [tenthYear, setTenthYear] = useState('');
   const [twelfthYear, setTwelfthYear] = useState('');

   // Restore from draft once loaded.
   useEffect(() => {
     if (!draftLoaded || !draft || Object.keys(draft).length === 0) return;
     if (draft.step !== undefined) setStep(draft.step);
     if (draft.courseId) setCourseId(draft.courseId);
      if (draft.eligibilityChecked) setEligibilityChecked(true);
     if (draft.payDone) setPayDone(true);
     if (draft.tenthPct) setTenthPct(draft.tenthPct);
     if (draft.twelfthPct) setTwelfthPct(draft.twelfthPct);
     if (draft.tenthYear) setTenthYear(draft.tenthYear);
     if (draft.twelfthYear) setTwelfthYear(draft.twelfthYear);
     if (draft.confirmAccuracy) setConfirmAccuracy(true);
   }, [draftLoaded, draft]);
 
   // Profile-academic defaults (reference L1103–1106).
   useEffect(() => {
     if (!profile || draftLoaded) return;
     setTenthPct(profile.academic?.tenth || '');
     setTwelfthPct(profile.academic?.twelfth || '');
     setTenthYear(profile.academic?.tenth_year || '');
     setTwelfthYear(profile.academic?.twelfth_year || '');
   }, [profile, draftLoaded]);
 
   const course = activeCourses.find((x) => x.id === courseId) || college?.courses.find((x) => x.id === courseId);

   useEffect(() => {
     if (!courseId && activeCourses[0]?.id) setCourseId(activeCourses[0].id);
   }, [activeCourses, courseId]);
 
   // A course change invalidates a previous eligibility verdict.
   useEffect(() => {
     setEligibilityResult(null);
     setEligibilityError(null);
     setEligibilityChecked(false);
   }, [courseId]);
 
   // Duplicate guard (reference L1117/1121–1123).
   const existingApp = (appsData?.applications || []).find(
     (a) =>
       a.college_id === collegeId &&
       a.course_id === courseId &&
       !['rejected', 'withdrawn', 'offer_unavailable'].includes(a.status),
   );
 
   // ─── Draft autosave (reference L1108–1110) ─────────────────────────────────
  const draftPayload = JSON.stringify({
    courseId,
    step,
    eligibilityChecked,
    payDone,
     tenthPct,
     twelfthPct,
     tenthYear,
     twelfthYear,
     confirmAccuracy,
   });
   useEffect(() => {
     if (!collegeId || !courseId || submitting) return;
     const t = setTimeout(() => {
       const data = JSON.parse(draftPayload) as DraftData;
       if (adapter) {
         void adapter.saveDraft({ collegeId, courseId, step, data })
           .then((result) => setDraftId(result.id))
           .catch(() => undefined);
       } else {
         saveDraft.mutate({
           college_id: collegeId,
           course_id: courseId,
           step,
           data: { ...data },
         });
       }
     }, 600);
     return () => clearTimeout(t);
     // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [adapter, draftPayload, collegeId, courseId, step]);
 
   // ─── Guards (reference L1111–1123) ────────────────────────────────────────
   if (collegeLoading) {
     return (
       <StudentPageShell className="space-y-5">
         <StudentSkeleton className="h-8 w-64" />
         <StudentSkeleton className="h-3 w-full rounded-full" />
         <StudentSkeleton className="h-[360px] rounded-[32px]" />
       </StudentPageShell>
     );
   }
   if (!college) {
     return <StudentPageShell><p className="py-20 text-center">College not found.</p></StudentPageShell>;
   }
   if (college.listing_type === 'information_listing') {
     return (
       <StudentPageShell className="space-y-4 text-center">
         <p className="text-lg font-bold" style={{ color: T.trust }}>Information Listing — Guidance Only</p>
         <p className="mx-auto max-w-xl text-sm" style={{ color: C.body }}>
           This college is an AARVETHU Information Listing, not a verified partner. Online admission applications are not available here — ask a guide for free, consent-based guidance instead.
         </p>
         <div className="flex flex-wrap justify-center gap-2">
           <Btn onClick={() => router.push(`/guides?collegeId=${college.id}`)}>Get free guidance</Btn>
           <Btn variant="outline" onClick={() => router.push(`/colleges/${collegeId}`)}>Back to college profile</Btn>
         </div>
       </StudentPageShell>
     );
   }
   if (!course) {
     return (
       <StudentPageShell className="text-center">
         <p className="font-bold mb-2" style={{ color: T.trust }}>
           This course is no longer available
         </p>
         <p className="text-sm mb-4" style={{ color: C.body }}>
           It may have been archived by the college since you started this application.
         </p>
         <Btn onClick={() => router.push(`/colleges/${collegeId}`)}>Back to college profile</Btn>
       </StudentPageShell>
     );
   }
   if (existingApp) {
     return (
       <StudentPageShell className="text-center">
         <p className="font-bold mb-2" style={{ color: T.trust }}>
           You already have an application here
         </p>
         <p className="text-sm mb-1" style={{ color: C.body }}>
           Application {existingApp.app_number} for {existingApp.course_name} at{' '}
           {existingApp.college_name} is already{' '}
           {existingApp.status.replace(/_/g, ' ')}.
         </p>
         <p className="text-sm mb-4" style={{ color: C.body }}>
           Applying again isn&apos;t needed — you can view or continue it below.
         </p>
         <Btn onClick={() => router.push(`/applications?focus=${existingApp.id}`)}>
           View this application
         </Btn>
       </StudentPageShell>
     );
   }
 
   // Application fee model (AY 2027–28 deduction model): the student pays the
   // college's listed fee (₹0–750) only. AARVETHU's ₹250 application service
   // charge is deducted from that fee, never added on top. Mirrors the server's
   // admission.application_fee bound so the displayed total never drifts.
   const collegeFee = Math.max(0, Math.min(MAX_COLLEGE_APPLICATION_FEE, Math.round(Number(college?.admission?.application_fee) || 0)));
   const appFee = collegeFee;
 
   // ─── Step 3 Pay: create app → pay fee (server-real path) ────
   async function handlePay() {
     if (processing || !payConsent || !confirmAccuracy) return;
     setProcessing(true);
     try {
       // 1. Create the application (reference submit() creates it with the payment).
       const app = await api<{ id: string; app_number: string }>('/applications', {
         method: 'POST',
         body: JSON.stringify({ college_id: collegeId, course_id: courseId }),
       });
       // The wizard intentionally uses the single UPI mock path; the reusable
       // tracker payment modal demonstrates all supported payment-method labels.
       const result = await api<{ status: string }>('/payments', {
         method: 'POST',
         body: JSON.stringify({
           application_id: app.id,
           type: 'application_fee',
           method: 'UPI',
           outcome: 'success',
           consent: true,
         }),
       });
       if (result.status === 'paid') {
         setPayDone(true);
         notify('Payment successful (Demo).');
       } else {
         notify('Payment failed (Demo). You can retry.');
       }
     } catch (err) {
       notify(err instanceof Error ? err.message : 'Payment failed.');
     } finally {
       setProcessing(false);
     }
   }
 
   // ─── Submit (reference L1124–1152): clear draft + navigate ───────────────
   async function submit() {
     if (submitting) return;
     if (college?.listing_type === 'information_listing') {
       notify('Information Listing — guidance only. Applications are not accepted for this college.');
       return;
     }
     setSubmitting(true);
     try {
       if (adapter) {
         if (!draftId) throw new Error('Save the application draft before submitting.');
         const application = await adapter.submit({
           draftId,
           collegeId,
           courseId,
           data: JSON.parse(draftPayload),
         });
         notify(`Application ${application.app_number} submitted for student review.`);
         adapter.onSubmitted?.(application);
         return;
       }
       await api(`/applications/draft?college_id=${collegeId}&course_id=${courseId}`, {
         method: 'DELETE',
       });
       notify('Application complete.');
       router.push('/applications');
     } catch (error) {
       if (adapter) {
         notify(error instanceof Error ? error.message : 'Could not submit application.');
         return;
       }
       notify('Almost done — we could not clear your draft. You can ignore this.');
       router.push('/applications');
     }
   }
 
   const continueDisabled =
     (step === 1 && !eligibilityChecked) ||
     (step === 2 && ((tenthPct !== '' && !validPct(tenthPct)) || (twelfthPct !== '' && !validPct(twelfthPct)))) ||
     (step === 3 && !payDone);
 
   const wizard = (
       <div className="mx-auto max-w-2xl">
        <h1 className="mb-1 text-2xl font-bold text-lumina-foreground">
          Apply — {college.name}
        </h1>
       <p className="mb-6 text-sm text-lumina-muted-foreground">
         {STEPS[step]} ({step + 1} of {STEPS.length})
       </p>
       <div className="flex gap-1 mb-6">
         {STEPS.map((s, i) => (
           <div
             key={s}
             className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-green-500' : 'bg-lumina-secondary'}`}
           />
         ))}
       </div>
 
       <StudentCard key={step} className={`p-5 ${dir === 'back' ? 'aur-slide-back' : 'aur-slide-fwd'}`}>
         {/* Step 0 — Course */}
         {step === 0 && (
           <div className="space-y-3">
              {activeCourses.map((co) => (
                <label
                  key={co.id}
                  className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 ${courseId === co.id ? 'border-green-500 bg-green-50 dark:bg-green-950/40' : 'border-transparent bg-lumina-secondary'}`}
                >
                  <div className="min-w-0">
                    <input
                      type="radio"
                      name="course"
                      className="mr-2"
                      checked={courseId === co.id}
                      onChange={() => setCourseId(co.id)}
                    />
                    {/* Derived identity + branch (migration 086): the student picks
                        a real offering whose label is the same one they filtered
                        the college by, so "B.Tech CSE" here is "B.Tech CSE" there.
                        `course_id` remains the submitted value. */}
                    <span className="text-sm font-medium">{co.degree} {co.shortform}</span>
                    {co.branch && (
                      <span className="ml-2 text-xs text-lumina-muted-foreground">{co.branch}</span>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-lumina-muted-foreground">
                    {fmtMoney(co.fees.tuition)}/yr
                  </span>
                </label>
              ))}
           </div>
         )}
 
         {/* Step 1 — Eligibility (real server-side check, micro-commitment) */}
         {step === 1 && (
           <div className="space-y-4">
             <div>
               <p className="text-sm font-medium">Eligibility for {course.name}:</p>
               <p className="mt-1 text-sm text-lumina-muted-foreground">
                 {course.eligibility}
               </p>
             </div>
 
             {!eligibilityResult ? (
               <Btn
                 tone="action"
                 disabled={eligCheck.isPending || eligibilityPending}
                 onClick={async () => {
                   setEligibilityError(null);
                   if (adapter) {
                     setEligibilityPending(true);
                     try {
                       setEligibilityResult(await adapter.checkEligibility({ collegeId, courseId }));
                     } catch (error) {
                       setEligibilityError(error instanceof Error ? error.message : 'Could not check eligibility. Please try again.');
                     } finally {
                       setEligibilityPending(false);
                     }
                     return;
                   }
                   eligCheck.mutate(
                     { college_id: collegeId, course_id: courseId },
                     {
                       onSuccess: (res) => setEligibilityResult(res),
                       onError: (e) =>
                         setEligibilityError(e instanceof Error ? e.message : 'Could not check eligibility. Please try again.'),
                     },
                   );
                 }}
               >
                 {eligCheck.isPending || eligibilityPending ? 'Checking…' : 'Check Eligibility'}
               </Btn>
             ) : (
               <div className={`rounded-2xl border p-4 ${eligibilityResult.eligible ? 'border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/40' : 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40'}`}>
                 <p className={`flex items-center gap-1.5 text-sm font-semibold ${eligibilityResult.eligible ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
                   {eligibilityResult.eligible ? <I.CheckCircle size={16} /> : <I.Info size={16} />}
                   {eligibilityResult.eligible
                     ? 'You meet this course\'s criteria'
                     : 'You do not meet this course\'s criteria yet'}
                 </p>
                 {eligibilityResult.reasons?.filter(Boolean).map((reason) => (
                   <p key={reason} className="mt-1.5 text-xs text-lumina-muted-foreground">
                     {reason}
                   </p>
                 ))}
                 {eligibilityResult.notes?.filter(Boolean).map((note) => (
                   <p key={note} className="mt-1 text-xs text-lumina-muted-foreground">
                     {note}
                   </p>
                 ))}
                 {eligibilityResult.eligible && (
                   <label className="flex items-start gap-2 text-sm mt-3">
                     <input
                       type="checkbox"
                       checked={eligibilityChecked}
                       onChange={(e) => setEligibilityChecked(e.target.checked)}
                     />
                     I confirm that I meet this eligibility criteria.
                   </label>
                 )}
               </div>
             )}
 
             {eligibilityError && (
               <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                 {eligibilityError}
               </p>
             )}
           </div>
         )}
 
         {/* Step 2 — Your details */}
         {step === 2 && (
           <div className="space-y-3">
             <Field label="Full name">
               <TInput defaultValue={adapter?.student.name || user?.name} />
             </Field>
             <Field label="Date of birth">
               <TInput defaultValue={profile?.personal?.dob} type="date" />
             </Field>
             <div className="grid grid-cols-2 gap-3">
                <Field label="10th percentage (%)">
                 <TInput
                   type="number"
                   min={0}
                   max={100}
                   value={tenthPct}
                   onChange={(e) => setTenthPct(e.target.value)}
                 />
               </Field>
               <Field label="10th passing year">
                 <TInput
                   value={tenthYear}
                   onChange={(e) => setTenthYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                 />
               </Field>
                <Field label="12th percentage (%)">
                 <TInput
                   type="number"
                   min={0}
                   max={100}
                   value={twelfthPct}
                   onChange={(e) => setTwelfthPct(e.target.value)}
                 />
               </Field>
               <Field label="12th passing year">
                 <TInput
                   value={twelfthYear}
                   onChange={(e) => setTwelfthYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                 />
               </Field>
             </div>
             {(tenthPct !== '' && !validPct(tenthPct)) || (twelfthPct !== '' && !validPct(twelfthPct)) ? (
               <p className="text-xs text-red-700">
                 Percentages must be between 0 and 100.
               </p>
             ) : null}
             <Field label="Entrance exam score (if applicable)">
               <TInput defaultValue={profile?.academic?.marks} />
             </Field>
              <p className="text-xs text-lumina-muted-foreground">
                Percentages are optional but help colleges review your application faster — saved to
                your profile. Other fields pulled from your profile where available — update anytime
                in My Profile.
              </p>
           </div>
         )}
 
         {/* Step 3 — Application fee */}
         {step === 3 && (
           <div>
             <DemoTag />
             <p className="mt-2 text-xs font-semibold text-red-700">
               Payment Sandbox — No Real Money
             </p>
              <div className="text-sm mt-3 mb-4 space-y-1">
                <p>
                  Application fee: <span className="font-bold">{fmtMoney(appFee)}</span>
                </p>
                <p className="text-xs text-lumina-muted-foreground">
                  {fmtMoney(collegeFee)} college fee — the whole amount you pay. AARVETHU&apos;s ₹250 application service charge is deducted from it, not added.
                </p>
              </div>
             {adapter ? (
               <div className="rounded-2xl bg-lumina-secondary p-4 text-sm text-lumina-muted-foreground">
                 The student remains the payer. Submit the application, then use payment handback to open their existing mock payment step.
               </div>
             ) : !payDone ? (
               <div className="space-y-2">
                 <TInput placeholder="Card / UPI / Net Banking details (any value)" />
                 <label
                   className="flex items-start gap-2 rounded-xl bg-lumina-secondary p-2 text-xs"
                 >
                   <input
                     type="checkbox"
                     checked={payConsent}
                     onChange={(e) => setPayConsent(e.target.checked)}
                     className="mt-0.5"
                   />
                   I have read and agree to the{' '}
                   <span
                     role="link"
                     tabIndex={0}
                     onClick={(e) => {
                       e.preventDefault();
                       e.stopPropagation();
                       router.push('/terms');
                     }}
                     className="underline cursor-pointer"
                     style={{ color: T.trust }}
                   >
                     Terms &amp; Conditions
                   </span>{' '}
                   and{' '}
                   <span
                     role="link"
                     tabIndex={0}
                     onClick={(e) => {
                       e.preventDefault();
                       e.stopPropagation();
                       router.push('/refund-policy');
                     }}
                     className="underline cursor-pointer"
                     style={{ color: T.trust }}
                   >
                     Refund Policy
                   </span>
                   .
                 </label>
                 <label className="flex items-start gap-2 rounded-xl bg-lumina-secondary p-2 text-xs">
                   <input
                     type="checkbox"
                     checked={confirmAccuracy}
                     onChange={(e) => setConfirmAccuracy(e.target.checked)}
                     className="mt-0.5"
                   />
                   I confirm that the information provided is accurate.
                 </label>
                 <Btn className="w-full mt-2" disabled={!payConsent || !confirmAccuracy || processing} onClick={handlePay}>
                   {processing ? 'Processing…' : `Pay ${fmtMoney(appFee)} (Demo)`}
                 </Btn>
               </div>
             ) : (
               <p className="text-sm font-medium text-green-700">
                 ✓ Payment complete — you can proceed.
               </p>
             )}
           </div>
         )}
 
         {/* Step 4 — Review & finish. Submission already happened with payment. */}
         {step === 4 && (
           <div className="space-y-3 text-sm">
             <div className="rounded-2xl bg-lumina-secondary p-3 text-xs text-lumina-muted-foreground">
               Your application was submitted when the fee was paid. Review the saved details below,
               then finish to clear this local draft.
             </div>
             <p>
               <b>Full name: </b>
               {adapter?.student.name || user?.name}
             </p>
             <p>
               <b>Date of birth: </b>
               {profile?.personal?.dob || 'Not set'}
             </p>
             <p>
               <b>10th percentage: </b>
               {tenthPct || '—'} ({tenthYear || 'year not set'})
             </p>
             <p>
               <b>12th percentage: </b>
               {twelfthPct || '—'} ({twelfthYear || 'year not set'})
             </p>
             <p>
               <b>College: </b>
               {college.name}
             </p>
             <p>
               <b>Course: </b>
               {course.name}
             </p>
             <p>
               <b>Contact: </b>
               {adapter?.student.email || user?.email} · {maskMobile(adapter?.student.mobile || user?.mobile)}
             </p>
             <p>
               <b>Application fee: </b>
               {adapter ? 'Handback to student after submission' : payDone ? 'Paid ✓' : 'Not paid'}
             </p>
             <p className="border-t border-lumina-border pt-2 text-xs text-lumina-muted-foreground">
               Accuracy acknowledged before payment.
             </p>
           </div>
         )}
       </StudentCard>
 
        {/* Footer nav (reference L1159) */}
        <div className="aur-action-group md:flex-row md:justify-between mt-5">
          <Btn
            variant="ghost"
            onClick={() => {
              if (step === 0) {
                adapter?.onBack?.() || router.push(`/colleges/${collegeId}`);
                return;
              }
              setDir('back');
              setStep(step - 1);
            }}
          >
            Back
          </Btn>
          {step < STEPS.length - 1 ? (
            <Btn disabled={continueDisabled} onClick={() => { setDir('fwd'); setStep(step + 1); }}>
              Continue
            </Btn>
          ) : (
            <Btn
              disabled={submitting || adapter?.draftOnly || (!!adapter && !draftId)}
              onClick={submit}
              title={adapter?.draftOnly ? 'The student submits and pays their own application.' : undefined}
            >
              {adapter?.draftOnly
                ? 'Submit stays with the student'
                : submitting
                  ? 'Finishing…'
                  : adapter && !draftId
                    ? 'Saving draft…'
                    : 'Finish'}
            </Btn>
          )}
        </div>
       </div>
   );
   if (adapter?.embedded) return wizard;
   return <StudentPageShell>{wizard}</StudentPageShell>;
 }
 
