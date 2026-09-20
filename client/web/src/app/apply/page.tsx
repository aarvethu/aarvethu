 // Apply flow — ported from reference ApplyFlow (lines 1087–1160).
 // 6-step wizard: Course / Eligibility / Details / Documents / Fee / Review.
 // Adapted to the real API: the application is created (POST /applications) and
 // documents uploaded + application fee paid at step 4's Pay action; step 5's
 // Confirm & Submit clears the draft and navigates to My Applications.
 // Draft autosave (POST /applications/draft) mirrors reference L1108–1110.
 'use client';
 import { useEffect, useMemo, useState } from 'react';
 import { useRouter, useSearchParams } from 'next/navigation';
 import { Suspense } from 'react';
 import { T, C } from '@/lib/tokens';
  import { Btn, Field, TInput, DemoTag } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { useAuth } from '@/lib/auth-context';
 import { useToast } from '@/lib/toast-context';
 import { useCollegeDetail } from '@/hooks/use-college-detail';
 import { useStudentProfile } from '@/features/student/hooks';
  import {
    useApplications,
    useCreateApplication,
    useSaveDraft,
    useUploadDocument,
    usePay,
    useChecklist,
    useDocuments,
    // DigiLocker integration disabled (AGENTS.md §3.2).
    // useDigiLockerConnect,
    // useDigiLockerStatus,
    useEligibilityCheck,
    type EligibilityCheckResult,
  } from '@/features/admissions/hooks';
 import { api } from '@/lib/api-client';
 import { fmtMoney, maskMobile, validPct } from '@/lib/admissions-constants';
 import { StudentPageShell } from '@/components/ui/student-page-shell';
 import { StudentCard } from '@/components/ui/student-card';
 
 const DEFAULT_DOCS = [
   { key: 'photo', name: 'Passport photo', required: true },
   { key: 'govid', name: 'Government ID', required: true },
   { key: 'tenth', name: '10th Marksheet', required: true },
   { key: 'twelfth', name: '12th Marksheet', required: true },
   { key: 'tc', name: 'Transfer Certificate', required: false },
 ];
 
 const STEPS = ['Course', 'Eligibility', 'Your details', 'Documents', 'Application fee', 'Review & submit'];
 
  interface DraftData {
    courseId?: string;
    step?: number;
    eligibilityChecked?: boolean;
    // digilocker?: boolean; // DigiLocker disabled (AGENTS.md §3.2)
    docs?: Record<string, boolean>;
   payDone?: boolean;
   tenthPct?: string;
   twelfthPct?: string;
   tenthYear?: string;
   twelfthYear?: string;
 }
 
 function ApplyBody() {
   const router = useRouter();
   const params = useSearchParams();
   const { user } = useAuth();
   const { notify } = useToast();
 
   const collegeId = params?.get('collegeId') || '';
   const initialCourseId = params?.get('courseId') || '';
   const resume = params?.get('resume') === 'true';
 
   const { data: college, isLoading: collegeLoading } = useCollegeDetail(collegeId);
   const { data: profileData } = useStudentProfile();
   const { data: appsData } = useApplications();
   const createApp = useCreateApplication();
   const saveDraft = useSaveDraft();
   const uploadDoc = useUploadDocument();
    const pay = usePay();
    // DigiLocker integration disabled (AGENTS.md §3.2).
    // const digiConnect = useDigiLockerConnect();
    // const digiStatus = useDigiLockerStatus();
    const eligCheck = useEligibilityCheck();
 
   const profile = profileData?.profile;
   const existingDraft = null; // loaded below via query
 
   // Load draft for this college+course.
   const [draftLoaded, setDraftLoaded] = useState(false);
   const [draft, setDraft] = useState<DraftData>({});
 
   useEffect(() => {
     if (draftLoaded || !collegeId) return;
     (async () => {
       try {
         const params2 = new URLSearchParams({ college_id: collegeId });
         if (initialCourseId) params2.set('course_id', initialCourseId);
         const d = await api<DraftData & { form_data?: DraftData }>(
           `/applications/draft?${params2.toString()}`,
         );
         const data = d.form_data || d;
         if (data && (data.step !== undefined || data.courseId)) {
           setDraft(data);
         }
       } catch {
         // No draft — start fresh.
       } finally {
         setDraftLoaded(true);
       }
     })();
   }, [collegeId, initialCourseId, draftLoaded]);
 
   // ─── Wizard state (restored from draft or profile, reference L1092–1106) ───
   const activeCourses = (college?.courses || []).filter((co) => !co.archived);
   const [step, setStep] = useState(resume ? 4 : 0);
   const [courseId, setCourseId] = useState(
     initialCourseId || activeCourses[0]?.id || '',
   );
   const [eligibilityChecked, setEligibilityChecked] = useState(false);
   const [eligibilityResult, setEligibilityResult] = useState<EligibilityCheckResult | null>(null);
    const [eligibilityError, setEligibilityError] = useState<string | null>(null);
    // const [digilocker, setDigilocker] = useState(false); // DigiLocker disabled (AGENTS.md §3.2)
    const [docs, setDocs] = useState<Record<string, boolean>>({});
   const [payDone, setPayDone] = useState(false);
   const [payConsent, setPayConsent] = useState(false);
   const [confirmAccuracy, setConfirmAccuracy] = useState(false);
   const [processing, setProcessing] = useState(false);
   const [submitting, setSubmitting] = useState(false);
   const [createdAppId, setCreatedAppId] = useState<string | null>(null);
 
   const [tenthPct, setTenthPct] = useState('');
   const [twelfthPct, setTwelfthPct] = useState('');
   const [tenthYear, setTenthYear] = useState('');
   const [twelfthYear, setTwelfthYear] = useState('');

   // Files staged for upload (keyed by checklist key).
   const [files, setFiles] = useState<Record<string, File>>({});

   // Restore from draft once loaded.
   useEffect(() => {
     if (!draftLoaded || !draft || Object.keys(draft).length === 0) return;
     if (draft.step !== undefined) setStep(draft.step);
     if (draft.courseId) setCourseId(draft.courseId);
      if (draft.eligibilityChecked) setEligibilityChecked(true);
      // if (draft.digilocker) setDigilocker(true); // DigiLocker disabled (AGENTS.md §3.2)
      if (draft.docs) setDocs(draft.docs);
     if (draft.payDone) setPayDone(true);
     if (draft.tenthPct) setTenthPct(draft.tenthPct);
     if (draft.twelfthPct) setTwelfthPct(draft.twelfthPct);
     if (draft.tenthYear) setTenthYear(draft.tenthYear);
     if (draft.twelfthYear) setTwelfthYear(draft.twelfthYear);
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
 
   // A course change invalidates a previous eligibility verdict.
   useEffect(() => {
     setEligibilityResult(null);
     setEligibilityError(null);
     setEligibilityChecked(false);
   }, [courseId]);
 
   // Checklist (reference L1118: DEFAULT_DOCS + scorecard if exam).
   const checklist = useMemo(
     () =>
       DEFAULT_DOCS.concat(
         course && course.exam && course.exam !== 'None'
           ? [{ key: 'scorecard', name: 'Entrance Exam Scorecard', required: true }]
           : [],
       ),
     [course],
   );
   const missingRequired = checklist.filter((d) => d.required && !docs[d.key]);
 
   // Duplicate guard (reference L1117/1121–1123).
   const existingApp = (appsData?.applications || []).find(
     (a) =>
       a.college_id === collegeId &&
       a.course_id === courseId &&
       !['rejected', 'withdrawn'].includes(a.status),
   );
 
   // ─── Draft autosave (reference L1108–1110) ─────────────────────────────────
  const draftPayload = JSON.stringify({
    courseId,
    step,
    eligibilityChecked,
    // digilocker, // DigiLocker disabled (AGENTS.md §3.2)
    docs,
    payDone,
     tenthPct,
     twelfthPct,
     tenthYear,
     twelfthYear,
   });
   useEffect(() => {
     if (!collegeId || !courseId || submitting) return;
     const t = setTimeout(() => {
       saveDraft.mutate({
         college_id: collegeId,
         course_id: courseId,
         step,
         data: JSON.parse(draftPayload),
       });
     }, 600);
     return () => clearTimeout(t);
     // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [draftPayload, collegeId, courseId, step]);
 
   // ─── Guards (reference L1111–1123) ────────────────────────────────────────
   if (collegeLoading) {
     return (
       <StudentPageShell><p className="py-20 text-center text-sm text-lumina-muted-foreground">Loading…</p></StudentPageShell>
     );
   }
   if (!college) {
     return <StudentPageShell><p className="py-20 text-center">College not found.</p></StudentPageShell>;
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
 
   const appFee = Math.round(course.fees.tuition * 0.005) + 300;
 
   // ─── Step 4 Pay: create app → upload docs → pay fee (server-real path) ────
   async function handlePay() {
     if (processing) return;
     setProcessing(true);
     try {
       // 1. Create the application (reference submit() creates it with the payment).
       const app = await api<{ id: string; app_number: string }>('/applications', {
         method: 'POST',
         body: JSON.stringify({ college_id: collegeId, course_id: courseId }),
       });
       setCreatedAppId(app.id);
 
       // 2. Upload each selected document (single mutation path — useUploadDocument
       //    routes through api(), which attaches the CSRF token on POST).
       const uploads = checklist.filter((x) => docs[x.key] && (filesRef as Record<string, File>)[x.key]);
       for (const x of uploads) {
         await uploadDoc.mutateAsync({
           id: app.id,
           file: (filesRef as Record<string, File>)[x.key],
           name: x.name,
         });
       }
 
       // 3. Pay the application fee (900ms simulated gateway is server-side).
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
 
    // Files staged for upload (keyed by checklist key).
    const filesRef = files;
    function stageFile(key: string, f: File | null) {
     if (!f) return;
     setFiles((prev) => ({ ...prev, [key]: f }));
     setDocs((prev) => ({ ...prev, [key]: true }));
   }
 
   // ─── Submit (reference L1124–1152): clear draft + navigate ───────────────
   async function submit() {
     if (submitting) return;
     setSubmitting(true);
     try {
       await api(`/applications/draft?college_id=${collegeId}&course_id=${courseId}`, {
         method: 'DELETE',
       });
       notify('Application submitted!');
       router.push('/applications');
     } catch {
       notify('Application submitted!');
       router.push('/applications');
     }
   }
 
   const continueDisabled =
     (step === 1 && !eligibilityChecked) ||
     (step === 2 && !(validPct(tenthPct) && validPct(twelfthPct))) ||
     (step === 3 && missingRequired.length > 0) ||
     (step === 4 && !payDone);
 
   return (
      <StudentPageShell>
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
             className="h-1.5 flex-1 rounded-full"
             style={{ background: i <= step ? T.growth : C.border }}
           />
         ))}
       </div>
 
       <StudentCard className="p-5">
         {/* Step 0 — Course */}
         {step === 0 && (
           <div className="space-y-3">
              {activeCourses.map((co) => (
                <label
                  key={co.id}
                  className="flex items-center justify-between gap-3 flex-wrap rounded-xl p-3 cursor-pointer"
                  style={{
                    background: courseId === co.id ? `${T.growth}14` : T.sand,
                    border: courseId === co.id ? `1px solid ${T.growth}` : '1px solid transparent',
                  }}
                >
                  <div className="min-w-0">
                    <input
                      type="radio"
                      name="course"
                      className="mr-2"
                      checked={courseId === co.id}
                      onChange={() => setCourseId(co.id)}
                    />
                    <span className="text-sm font-medium">{co.name}</span>
                  </div>
                  <span className="text-xs shrink-0" style={{ color: C.body }}>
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
               <p className="text-sm mt-1" style={{ color: C.body }}>
                 {course.eligibility}
               </p>
             </div>
 
             {!eligibilityResult ? (
               <Btn
                 tone="action"
                 disabled={eligCheck.isPending}
                 onClick={() => {
                   setEligibilityError(null);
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
                 {eligCheck.isPending ? 'Checking…' : 'Check Eligibility'}
               </Btn>
             ) : (
               <div
                 className="rounded-xl p-4"
                 style={{
                   background: eligibilityResult.eligible ? `${T.growth}0f` : `${C.danger}0f`,
                   border: `1px solid ${eligibilityResult.eligible ? T.growth : C.danger}`,
                 }}
               >
                 <p className="text-sm font-semibold flex items-center gap-1.5" style={{ color: eligibilityResult.eligible ? T.growth : C.danger }}>
                   {eligibilityResult.eligible ? <I.CheckCircle size={16} /> : <I.Info size={16} />}
                   {eligibilityResult.eligible
                     ? 'You meet this course\'s criteria'
                     : 'You do not meet this course\'s criteria yet'}
                 </p>
                 {eligibilityResult.reasons?.filter(Boolean).map((reason) => (
                   <p key={reason} className="text-xs mt-1.5" style={{ color: C.body }}>
                     {reason}
                   </p>
                 ))}
                 {eligibilityResult.notes?.filter(Boolean).map((note) => (
                   <p key={note} className="text-xs mt-1" style={{ color: C.muted }}>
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
               <p className="text-xs" style={{ color: C.danger }}>
                 {eligibilityError}
               </p>
             )}
           </div>
         )}
 
         {/* Step 2 — Your details */}
         {step === 2 && (
           <div className="space-y-3">
             <Field label="Full name">
               <TInput defaultValue={user?.name} />
             </Field>
             <Field label="Date of birth">
               <TInput defaultValue={profile?.personal?.dob} type="date" />
             </Field>
             <div className="grid grid-cols-2 gap-3">
               <Field label="10th percentage (%) *">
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
               <Field label="12th percentage (%) *">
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
               <p className="text-xs" style={{ color: C.danger }}>
                 Percentages must be between 0 and 100.
               </p>
             ) : null}
             <Field label="Entrance exam score (if applicable)">
               <TInput defaultValue={profile?.academic?.marks} />
             </Field>
             <p className="text-xs" style={{ color: C.faint }}>
               10th and 12th percentages are mandatory and saved to your profile. Other fields pulled
               from your profile where available — update anytime in My Profile.
             </p>
           </div>
         )}
 
          {/* Step 3 — Documents (manual upload checklist; DigiLocker trust zone
              disabled — AGENTS.md §3.2) */}
          {step === 3 && (
            <div className="space-y-4">
              {/* DigiLocker trust zone disabled (AGENTS.md §3.2). Re-enable when
                  real credentials arrive. The manual document checklist below is
                  the sole document-upload path (real R2-backed app data).
              <div
                className="rounded-2xl p-4 space-y-3"
                style={{ background: `${T.trust}0a`, border: `1px solid ${T.trust}26` }}
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <TrustBadge
                    mode={digiStatus.data?.mode === 'production' ? 'live' : 'sandbox'}
                    label={digiStatus.data?.label}
                  />
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: T.trust }}>
                    <I.Lock size={13} /> Encrypted in transit
                  </span>
                </div>
                <button
                  onClick={async () => {
                    try {
                      const res = await digiConnect.mutateAsync();
                      setDigilocker(true);
                      const nd = { ...docs };
                      checklist.forEach((x) => {
                        if (x.key === 'tenth' || x.key === 'twelfth') nd[x.key] = true;
                      });
                      setDocs(nd);
                      setTenthPct(String(res.tenth.percentage));
                      setTenthYear(String(res.tenth.year));
                      setTwelfthPct(String(res.twelfth.percentage));
                      setTwelfthYear(String(res.twelfth.year));
                      notify(
                        res.mode === 'mock'
                          ? 'DigiLocker connected (Demo Sandbox).'
                          : 'DigiLocker connected.',
                      );
                    } catch {
                      notify('Could not connect DigiLocker. Please try again.');
                    }
                  }}
                  className="w-full rounded-xl p-3 flex items-center justify-between"
                  style={{ background: digilocker ? `${T.growth}14` : T.trust }}
                >
                  <span className="text-sm font-medium" style={{ color: digilocker ? T.growth : '#fff' }}>
                    {digilocker
                      ? `✓ ${digiStatus.data?.label ?? 'DigiLocker'} connected`
                      : `Connect DigiLocker — ${digiStatus.data?.label ?? 'Demo Sandbox'}`}
                  </span>
                  {digiStatus.data && digiStatus.data.mode !== 'production' && <DemoTag />}
                </button>
                <p className="text-[11px]" style={{ color: C.muted }}>
                  {digiStatus.data?.mode === 'production'
                    ? 'Your 10th and 12th marksheets are fetched directly from DigiLocker via API Setu.'
                    : 'Demo DigiLocker Sandbox — no real government data is accessed.'}
                </p>
              </div>
              */}
              <div>
               <p className="text-xs font-semibold mb-2" style={{ color: C.body }}>
                 Document checklist
               </p>
               {checklist.map((d) => (
                  <div
                    key={d.key}
                    className="flex items-center justify-between text-xs py-1.5 border-b gap-2 flex-wrap"
                    style={{ borderColor: C.bubble }}
                  >
                    <span className="flex-1 min-w-0">
                      {d.name}{' '}
                      {d.required ? (
                        <span style={{ color: C.danger }}>*</span>
                      ) : (
                        <span style={{ color: C.faint }}>(optional)</span>
                      )}
                    </span>
                   {docs[d.key] ? (
                     <span className="flex items-center gap-2">
                       <I.Check size={14} color={T.growth} />
                       <span className="text-[11px]" style={{ color: T.growth }}>
                         {files[d.key] ? 'Ready to upload' : 'Attached'}
                       </span>
                     </span>
                   ) : (
                     <label
                       className="text-xs font-medium cursor-pointer"
                       style={{ color: T.growth }}
                     >
                       Upload
                       <input
                         type="file"
                         className="hidden"
                         onChange={(e) => stageFile(d.key, e.target.files?.[0] || null)}
                       />
                     </label>
                   )}
                 </div>
               ))}
               {missingRequired.length > 0 && (
                 <p className="text-[11px] mt-2" style={{ color: C.danger }}>
                   Required: {missingRequired.map((d) => d.name).join(', ')}
                 </p>
               )}
             </div>
           </div>
         )}
 
         {/* Step 4 — Application fee */}
         {step === 4 && (
           <div>
             <DemoTag />
             <p className="text-xs font-semibold mt-2" style={{ color: C.danger }}>
               Payment Sandbox — No Real Money
             </p>
             <p className="text-sm mt-3 mb-4">
               Application fee: <span className="font-bold">{fmtMoney(appFee)}</span>
             </p>
             {!payDone ? (
               <div className="space-y-2">
                 <TInput placeholder="Card / UPI / Net Banking details (any value)" />
                 <label
                   className="flex items-start gap-2 text-xs rounded-xl p-2"
                   style={{ background: T.sand }}
                 >
                   <input
                     type="checkbox"
                     checked={payConsent}
                     onChange={(e) => setPayConsent(e.target.checked)}
                     className="mt-0.5"
                   />
                   I have read and agree to the Terms & Conditions and Refund Policy.
                 </label>
                 <Btn className="w-full mt-2" disabled={!payConsent || processing} onClick={handlePay}>
                   {processing ? 'Processing…' : `Pay ${fmtMoney(appFee)} (Demo)`}
                 </Btn>
               </div>
             ) : (
               <p className="text-sm font-medium" style={{ color: T.growth }}>
                 ✓ Payment complete — you can proceed.
               </p>
             )}
           </div>
         )}
 
         {/* Step 5 — Review & submit */}
         {step === 5 && (
           <div className="space-y-3 text-sm">
             <p>
               <b>Full name: </b>
               {user?.name}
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
               {user?.email} · {maskMobile(user?.mobile)}
             </p>
             <p>
               <b>Documents: </b>
               {checklist.filter((x) => docs[x.key]).map((x) => x.name).join(', ') || 'None'}
             </p>
             <p>
               <b>Application fee: </b>
               {payDone ? 'Paid ✓' : 'Not paid'}
             </p>
             <label className="flex items-start gap-2 pt-2 border-t" style={{ borderColor: C.border }}>
               <input
                 type="checkbox"
                 checked={confirmAccuracy}
                 onChange={(e) => setConfirmAccuracy(e.target.checked)}
               />
               I confirm that the information provided is accurate.
             </label>
           </div>
         )}
       </StudentCard>
 
        {/* Footer nav (reference L1159) */}
        <div className="aur-action-group md:flex-row md:justify-between mt-5">
          <Btn
            variant="ghost"
            onClick={() => (step === 0 ? router.push(`/colleges/${collegeId}`) : setStep(step - 1))}
          >
            Back
          </Btn>
          {step < STEPS.length - 1 ? (
            <Btn disabled={continueDisabled} onClick={() => setStep(step + 1)}>
              Continue
            </Btn>
          ) : (
            <Btn disabled={!confirmAccuracy || submitting} onClick={submit}>
              {submitting ? 'Submitting…' : 'Confirm & Submit'}
            </Btn>
          )}
        </div>
       </div>
     </StudentPageShell>
   );
 }
 
 export default function ApplyPage() {
   return (
     <RoleGate role="student">
       <Suspense fallback={null}>
         <ApplyBody />
       </Suspense>
     </RoleGate>
   );
 }
