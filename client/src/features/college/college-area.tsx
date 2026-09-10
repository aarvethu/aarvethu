 // features/college/college-area.tsx — the college partner portal (CollegeArea).
 //
 // Ported from reference CollegeArea (aarvethu-app-v8.html:1225–1374). Backed by
 // the real server API: GET /college/portal (detail + completion + ARV +
 // analytics), PATCH /college/{section}, PATCH /college/profile, PUT
 // /college/food-menu/{day}, POST /college/submit-verification, course CRUD,
 // seats, review reply, GET /college/applications + status transitions, chats,
 // and document view.
 //
 // College-role only; rendered by /college/onboarding and /college/dashboard.
 // Each tab lives in features/college/tabs/*.tsx (imported below) — this file is
 // the thin orchestrator: status banner + tab switch driven by ?tab=.
 'use client';
 import { useState } from 'react';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, Pill, StatCard, Field, TInput, TSelect, SearchSelect, ChatInput, Unavailable } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import {
   COLLEGE_STATUS_LABEL,
   COLLEGE_STATUS_COLOR,
   STATUS_LABEL,
   STATUS_COLOR,
   fmtMoney,
   maskMobile,
   SLA_HOURS,
 } from '@/lib/admissions-constants';
 import { downloadPDF } from '@/lib/pdf';
 import { INDIA_STATES, DISTRICTS_BY_STATE } from '@/lib/india';
 import {
   useCollegePortal,
   usePortalMotivation,
   useUpdateSection,
   useUpdateProfile,
   useSubmitVerification,
   useCourseActions,
   useReviewReply,
   useSaveFoodMenu,
   useCollegeApplications,
   useChangeApplicationStatus,
   useDocumentView,
 } from '@/features/college/hooks';
 import { useChats, useChatMessages, useSendChat } from '@/features/engagement/hooks';
 import { useAuth } from '@/lib/auth-context';
 import { useToast } from '@/lib/toast-context';
 import { useTabParam } from '@/lib/use-tab-param';
 import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';
 import type { PortalAnalytics } from '@/features/college/hooks';
 
 const TABS = [
   'overview', 'profile', 'courses', 'admission', 'placement', 'startup', 'career',
   'hostel', 'food', 'infrastructure', 'applications', 'seats', 'reviews',
   'questions', 'documents', 'analytics',
 ] as const;
 
 export function CollegeArea() {
   const { user } = useAuth();
   const { notify } = useToast();
   const { data, isLoading, error } = useCollegePortal();
   const submit = useSubmitVerification();
   const { active: tab } = useTabParam(TABS, 'overview');
   const [submitting, setSubmitting] = useState(false);
 
   if (isLoading) {
     return (
       <div className="max-w-6xl mx-auto px-5 py-8">
         <p className="text-sm" style={{ color: C.faint }}>Loading your portal…</p>
       </div>
     );
   }
 
   if (error || !data) {
     return (
       <div className="max-w-6xl mx-auto px-5 py-8">
         <Card className="p-6">
           <p className="font-bold mb-2" style={{ color: T.midnight }}>Unable to load your college portal</p>
           <p className="text-sm mb-4" style={{ color: C.body }}>
             {error instanceof Error ? error.message : 'Please try again.'}
           </p>
           <Btn onClick={() => window.location.reload()}>Retry</Btn>
         </Card>
       </div>
     );
   }
 
   const c = data.college;
   const status = c.partner_status;
   const notVerified = status !== 'verified';
   const missing = data.completion.missing_sections || [];
 
   function handleSubmit() {
     setSubmitting(true);
     submit.mutate(undefined, {
       onSuccess: () => notify('Submitted for AARVETHU verification.'),
       onSettled: () => setSubmitting(false),
     });
   }
 
   return (
     <div className="max-w-6xl mx-auto px-5 py-8">
       <div className="flex items-center justify-between flex-wrap gap-3 mb-1">
         <h1 className="text-2xl font-bold" style={{ color: T.midnight }}>
           {c.name} — College Portal
         </h1>
         <Pill color={COLLEGE_STATUS_COLOR[status]}>{COLLEGE_STATUS_LABEL[status] || status}</Pill>
       </div>
       <p className="text-sm mb-5" style={{ color: '#475569' }}>
         Logged in as {user?.name} · College ID:{' '}
         <span className="font-mono font-semibold" style={{ color: T.midnight }}>
           {c.college_code || '—'}
         </span>
       </p>
 
       {notVerified && (
         <Card
           className="p-4 mb-5 flex items-center justify-between flex-wrap gap-3"
           style={{ background: `${T.copper}14`, borderColor: T.copper }}
         >
           <div>
             <p className="text-sm font-medium">Profile completion: {data.completion.percent}%</p>
             {missing.length > 0 && (
               <p className="text-xs mt-1" style={{ color: '#475569' }}>
                 Missing: {missing.join(', ')}
               </p>
             )}
             {c.correction_note && (
               <p className="text-xs mt-1" style={{ color: '#E11D48' }}>
                 Correction requested: {c.correction_note}
               </p>
             )}
           </div>
           <Btn
             tone="copper"
             className="!text-xs"
             onClick={handleSubmit}
             disabled={submitting || submit.isPending}
           >
             {submitting || submit.isPending
               ? 'Submitting…'
               : status === 'correction_required'
                 ? 'Resubmit for verification'
                 : 'Submit for verification'}
           </Btn>
         </Card>
       )}
 
       {tab === 'overview' && <OverviewTab c={c} analytics={data.analytics} />}
       {tab === 'profile' && <ProfileTab c={c} />}
       {tab === 'courses' && <CoursesTab c={c} notify={notify} />}
       {tab === 'admission' && <SectionEditorTab c={c} section="admission" title="Admission process" />}
       {tab === 'placement' && <PlacementTab c={c} />}
       {tab === 'startup' && <StartupTab c={c} />}
       {tab === 'career' && <CareerTab c={c} />}
       {tab === 'hostel' && <HostelTab c={c} />}
       {tab === 'food' && <FoodTab c={c} />}
       {tab === 'infrastructure' && <InfraTab c={c} />}
       {tab === 'applications' && <ApplicationsTab />}
       {tab === 'seats' && <SeatsTab c={c} />}
       {tab === 'reviews' && <ReviewsTab c={c} notify={notify} />}
       {tab === 'questions' && <QuestionsTab />}
       {tab === 'documents' && <DocumentsTab />}
       {tab === 'analytics' && <AnalyticsTab analytics={data.analytics} notify={notify} />}
     </div>
   );
 }
 
 /* ─── Overview ─────────────────────────────────────────────────────────────── */
 
 function OverviewTab({ c, analytics }: { c: CollegeDetail; analytics: PortalAnalytics }) {
   const hostel = c.infra?.hostel_boys || c.infra?.hostel_girls;
   const legalNaac = c.legal?.naac || 'Not available';
 
   function downloadProspectus() {
     downloadPDF(
       `${c.name.replace(/\s+/g, '_')}_Prospectus.pdf`,
       `${c.name} — Prospectus (Demo/Sandbox)`,
       [
         `Institution type: ${c.institution_type}`,
         `Ownership: ${c.ownership}`,
         `Established: ${c.established_year ?? '—'}`,
         `Location: ${c.city}, ${c.state}`,

(Showing lines 1-180 of 1127. Use offset=181 to continue.)