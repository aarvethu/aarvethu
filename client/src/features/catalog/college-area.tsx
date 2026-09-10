 // features/catalog/college-area.tsx — the college partner portal (CollegeArea).
 //
 // Ported from reference CollegeArea (aarvethu-app-v8.html:1225–1374). Backed by
 // the real server API: GET /college/portal (detail + completion + ARV +
 // analytics), PATCH /college/{section}, PATCH /college/profile, PUT
 // /college/food-menu/{day}, POST /college/submit-verification, course CRUD,
 // seats, review reply, GET /college/applications + status transitions, chats,
 // and document view.
 //
 // College-role only; rendered by /college/onboarding and /college/dashboard.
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
 } from '@/features/catalog/hooks';
 import { useCollegeApplications, useChangeApplicationStatus, useDocumentView } from '@/features/admissions/hooks';
 import { useChats, useChatMessages, useSendChat } from '@/features/engagement/hooks';
 import { useAuth } from '@/lib/auth-context';
 import { useToast } from '@/lib/toast-context';
 import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';
 import type { PortalAnalytics } from '@/features/catalog/hooks';
 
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
   const [tab, setTab] = useState<string>('overview');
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
 
       <div className="flex gap-2 mb-6 border-b overflow-x-auto" style={{ borderColor: C.border }}>
         {TABS.map((t) => (
           <button
             key={t}
             onClick={() => setTab(t)}
             className="px-3 py-2 text-sm font-semibold capitalize whitespace-nowrap"
             style={{
               color: tab === t ? T.jade : '#94A3B8',
               borderBottom: tab === t ? `2px solid ${T.jade}` : '2px solid transparent',
             }}
           >
             {t}
           </button>
         ))}
       </div>
 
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
         '',
         'Courses:',
         ...(c.courses || []).map((co) => `  • ${co.name} — ${fmtMoney(co.fees.tuition)}/yr`),
         '',
         'This prospectus is generated from AARVETHU sandbox data for demonstration purposes.',
       ],
     );
   }
 
   return (
     <div className="space-y-4">
       <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#475569' }}>Type</p>
           <p className="font-semibold text-sm">{c.institution_type}</p>
         </Card>
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#475569' }}>Accreditation</p>
           <p className="font-semibold text-sm">{legalNaac}</p>
         </Card>
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#475569' }}>AARVETHU Score</p>
           <p className="font-semibold text-sm">{c.score}/100</p>
         </Card>
         <Card className="p-3">
           <p className="text-xs" style={{ color: '#475569' }}>Hostel</p>
           <p className="font-semibold text-sm">{hostel ? 'Available' : 'Not available'}</p>
         </Card>
       </div>
 
       <Card className="p-4">
         <p className="font-semibold text-sm mb-2 flex items-center gap-1.5">
           AARVETHU Value Insight
           <Pill color={T.copper}>Not a ranking</Pill>
         </p>
         {c.placement?.avg_package ? (
           <p className="text-xs" style={{ color: '#475569' }}>
             Estimated total course cost of {fmtMoney(c.courses?.[0]?.fees.total)}, against a verified average
             placement package of {fmtMoney(c.placement.avg_package)}. This does not guarantee employment or
             return on investment.
           </p>
         ) : (
           <Unavailable label="Not enough verified cost and outcome data yet to compute a Value Insight." />
         )}
       </Card>
 
       <Card className="p-4 flex items-center justify-between flex-wrap gap-2">
         <div>
           <p className="font-semibold text-sm">Prospectus</p>
           <p className="text-xs" style={{ color: '#94A3B8' }}>
             Demo/sandbox summary compiled from listed college data.
           </p>
         </div>
         <Btn variant="outline" tone="jade" className="!text-xs" onClick={downloadProspectus}>
           <I.Download size={12} className="inline mr-1" />
           Download prospectus
         </Btn>
       </Card>
     </div>
   );
 }
 
 /* ─── Profile editor ───────────────────────────────────────────────────────── */
 
 function ProfileTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const updateProfile = useUpdateProfile();
   const updateSection = useUpdateSection();
 
   const [basic, setBasic] = useState({
     name: c.name || '', short_name: c.short_name || '', established_year: String(c.established_year || ''),
     website: c.website || '', official_email: c.official_email || '', official_phone: c.official_phone || '',
     alt_phone: c.alt_phone || '',
   });
   const [legal, setLegal] = useState({
     aishe: c.legal?.aishe || '', ugc: c.legal?.ugc || '', aicte: c.legal?.aicte || '',
     naac: c.legal?.naac || '', nba: c.legal?.nba || '', nirf: c.legal?.nirf || '',
     affiliation_number: c.legal?.affiliation_number || '', validity: c.legal?.validity || '',
   });
   const [rep, setRep] = useState({
     name: c.representative?.name || '', designation: c.representative?.designation || '',
     email: c.representative?.email || '', mobile: c.representative?.mobile || '',
     department: c.representative?.department || '',
   });
   const [loc, setLoc] = useState({
     state: c.state || '', district: c.district || '', city: c.city || '',
     locality: c.locality || '', pin: c.pin || '', address: c.address || '',
   });
   const [bank, setBank] = useState({
     account_name: c.bank_details?.account_name || '', account_number: c.bank_details?.account_number || '',
     ifsc: c.bank_details?.ifsc || '',
   });
 
   function saveBasic() {
     updateProfile.mutate(basic as Record<string, string>, { onSuccess: () => notify('Saved.') });
   }
   function saveLocation() {
     updateProfile.mutate(loc as Record<string, string>, { onSuccess: () => notify('Saved.') });
   }
 
   return (
     <div className="space-y-4">
       <Card className="p-4 space-y-3">
         <p className="text-sm font-bold">Basic details</p>
         <div className="grid md:grid-cols-2 gap-3">
           <Field label="Name"><TInput value={basic.name} onChange={(e) => setBasic({ ...basic, name: e.target.value })} /></Field>
           <Field label="Short name"><TInput value={basic.short_name} onChange={(e) => setBasic({ ...basic, short_name: e.target.value })} /></Field>
           <Field label="Year established"><TInput value={basic.established_year} onChange={(e) => setBasic({ ...basic, established_year: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></Field>
           <Field label="Website"><TInput value={basic.website} onChange={(e) => setBasic({ ...basic, website: e.target.value })} /></Field>
           <Field label="Official email"><TInput value={basic.official_email} onChange={(e) => setBasic({ ...basic, official_email: e.target.value })} /></Field>
           <Field label="Official phone"><TInput value={basic.official_phone} onChange={(e) => setBasic({ ...basic, official_phone: e.target.value })} /></Field>
           <Field label="Alt phone"><TInput value={basic.alt_phone} onChange={(e) => setBasic({ ...basic, alt_phone: e.target.value })} /></Field>
         </div>
         <Btn className="!text-xs" onClick={saveBasic}>Save basic details</Btn>
       </Card>
 
       <Card className="p-4 space-y-3">
         <p className="text-sm font-bold">Legal &amp; recognition</p>
         <div className="grid md:grid-cols-2 gap-3">
           {(
             [
               ['aishe', 'AISHE Code'], ['ugc', 'UGC recognition'], ['aicte', 'AICTE approval'],
               ['naac', 'NAAC'], ['nba', 'NBA'], ['nirf', 'NIRF'],
               ['affiliation_number', 'Affiliation number'], ['validity', 'Accreditation validity'],
             ] as [keyof typeof legal, string][]
           ).map(([k, l]) => (
             <Field key={k} label={l}>
               <TInput value={legal[k] || ''} onChange={(e) => setLegal({ ...legal, [k]: e.target.value })} />
             </Field>
           ))}
         </div>
         <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'legal', data: legal as Record<string, unknown> }, { onSuccess: () => notify('Saved.') })}>
           Save legal &amp; recognition
         </Btn>
       </Card>
 
       <Card className="p-4 space-y-3">
         <p className="text-sm font-bold">Official representative</p>
         <div className="grid md:grid-cols-2 gap-3">
           {(
             [
               ['name', 'Name'], ['designation', 'Designation'], ['email', 'Official email'],
               ['mobile', 'Official mobile'], ['department', 'Department'],
             ] as [keyof typeof rep, string][]
           ).map(([k, l]) => (
             <Field key={k} label={l}>
               <TInput value={rep[k] || ''} onChange={(e) => setRep({ ...rep, [k]: e.target.value })} />
             </Field>
           ))}
         </div>
         <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'representative', data: rep as Record<string, unknown> }, { onSuccess: () => notify('Saved.') })}>
           Save official representative
         </Btn>
       </Card>
 
       <Card className="p-4 space-y-3">
         <p className="text-sm font-bold">Location</p>
         <div className="grid md:grid-cols-2 gap-3">
           <Field label="State">
             <SearchSelect
               options={INDIA_STATES.map((s) => ({ value: s, label: s }))}
               value={loc.state}
               onChange={(v) => { setLoc({ ...loc, state: v, district: '', city: '' }); }}
               placeholder="Search state…"
             />
           </Field>
           <Field label="District">
             {DISTRICTS_BY_STATE[loc.state] ? (
               <SearchSelect
                 options={DISTRICTS_BY_STATE[loc.state].map((d) => ({ value: d, label: d }))}
                 value={loc.district}
                 onChange={(v) => setLoc({ ...loc, district: v, city: '' })}
                 placeholder="Search district…"
                 disabled={!loc.state}
                 emptyText="No districts available yet."
               />
             ) : (
               <TInput value={loc.district} disabled={!loc.state} onChange={(e) => setLoc({ ...loc, district: e.target.value })}
                 placeholder={loc.state ? 'Type your district' : 'Select a state first'} />
             )}
           </Field>
           <Field label="City / Town"><TInput value={loc.city} onChange={(e) => setLoc({ ...loc, city: e.target.value })} /></Field>
           <Field label="Locality"><TInput value={loc.locality} onChange={(e) => setLoc({ ...loc, locality: e.target.value })} /></Field>
           <Field label="PIN code"><TInput value={loc.pin} onChange={(e) => setLoc({ ...loc, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></Field>
           <Field label="Full address"><TInput value={loc.address} onChange={(e) => setLoc({ ...loc, address: e.target.value })} /></Field>
         </div>
         <Btn className="!text-xs" onClick={saveLocation}>Save location</Btn>
       </Card>
 
       <Card className="p-4 space-y-3">
         <p className="text-sm font-bold">Bank details</p>
         <div className="grid md:grid-cols-2 gap-3">
           <Field label="Account name"><TInput value={bank.account_name} onChange={(e) => setBank({ ...bank, account_name: e.target.value })} /></Field>
           <Field label="Account number"><TInput value={bank.account_number} onChange={(e) => setBank({ ...bank, account_number: e.target.value })} /></Field>
           <Field label="IFSC"><TInput value={bank.ifsc} onChange={(e) => setBank({ ...bank, ifsc: e.target.value })} /></Field>
         </div>
         <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'bank', data: bank as Record<string, unknown> }, { onSuccess: () => notify('Saved.') })}>
           Save bank details
         </Btn>
       </Card>
     </div>
   );
 }
 
 /* ─── Courses editor ───────────────────────────────────────────────────────── */
 
 function CoursesTab({ c, notify }: { c: CollegeDetail; notify: (m: string) => void }) {
   const actions = useCourseActions();
   const [form, setForm] = useState({ name: '', degree: '', department: '', duration: '', eligibility: '', exam: '', seatsTotal: '', tuition: '' });
   const [editingId, setEditingId] = useState<string | null>(null);
   const [editForm, setEditForm] = useState<Record<string, string>>({});
 
   function addCourse() {
     if (!form.name) { notify('Course name is required.'); return; }
     actions.add.mutate({
       name: form.name, degree: form.degree, department: form.department, duration: form.duration,
       eligibility: form.eligibility, exam: form.exam, seats_total: +form.seatsTotal || 0, tuition: +form.tuition || 0,
     } as Record<string, unknown>, {
       onSuccess: () => {
         notify('Course added.');
         setForm({ name: '', degree: '', department: '', duration: '', eligibility: '', exam: '', seatsTotal: '', tuition: '' });
       },
     });
   }
 
   function startEdit(co: CourseDetail) {
     setEditingId(co.id);
     setEditForm({ name: co.name, degree: co.degree, department: co.department, duration: co.duration, eligibility: co.eligibility, exam: co.exam, tuition: String(co.fees.tuition || '') });
   }
   function saveEdit(id: string) {
     actions.update.mutate({ id, data: editForm as Record<string, unknown> }, { onSuccess: () => { setEditingId(null); notify('Course updated.'); } });
   }
   function removeCourse(co: CourseDetail) {
     if (!window.confirm(`Delete "${co.name}"? If it has linked application records it will be archived (hidden from new applications) rather than deleted, to preserve those records.`)) return;
     actions.remove.mutate(co.id, { onSuccess: (res) => notify((res as { message?: string }).message || 'Course removed.') });
   }
   function restoreCourse(co: CourseDetail) {
     actions.restore.mutate(co.id, { onSuccess: () => notify('Course restored.') });
   }
 
   return (
     <div className="space-y-3">
       {c.courses.map((co) => (
         <Card key={co.id} className="p-4" style={co.archived ? { opacity: 0.6 } : {}}>
           {editingId === co.id ? (
             <div className="space-y-2">
               <div className="grid md:grid-cols-2 gap-2">
                 <TInput value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="Course name" />
                 <TInput value={editForm.degree} onChange={(e) => setEditForm({ ...editForm, degree: e.target.value })} placeholder="Degree" />
                 <TInput value={editForm.department} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })} placeholder="Department" />
                 <TInput value={editForm.duration} onChange={(e) => setEditForm({ ...editForm, duration: e.target.value })} placeholder="Duration" />
                 <TInput value={editForm.eligibility} onChange={(e) => setEditForm({ ...editForm, eligibility: e.target.value })} placeholder="Eligibility" />
                 <TInput value={editForm.exam} onChange={(e) => setEditForm({ ...editForm, exam: e.target.value })} placeholder="Entrance exam" />
                 <TInput value={editForm.tuition} onChange={(e) => setEditForm({ ...editForm, tuition: e.target.value.replace(/\D/g, '') })} placeholder="Tuition fee (₹/yr)" />
               </div>
               <div className="flex gap-2">
                 <Btn className="!text-xs" onClick={() => saveEdit(co.id)}>Save</Btn>
                 <Btn variant="ghost" className="!text-xs" onClick={() => setEditingId(null)}>Cancel</Btn>
               </div>
             </div>
           ) : (
             <>
               <div className="flex items-start justify-between gap-2">
                 <div>
                   <p className="font-semibold text-sm">{co.name} · {co.degree}{co.archived && <span style={{ color: C.faint }}> (archived)</span>}</p>
                   <p className="text-xs mt-0.5" style={{ color: '#475569' }}>
                     {co.department} · {co.duration} · {fmtMoney(co.fees.tuition)}/yr · Entrance: {co.exam || 'None'}
                   </p>
                 </div>
                 <div className="flex items-center gap-2">
                   <Btn variant="ghost" className="!text-xs" onClick={() => startEdit(co)}>Edit</Btn>
                   {co.archived ? (
                     <button onClick={() => restoreCourse(co)} className="text-xs underline font-medium" style={{ color: T.jade }}>Restore</button>
                   ) : (
                     <button onClick={() => removeCourse(co)} className="text-xs underline font-medium" style={{ color: '#E11D48' }}>Delete</button>
                   )}
                 </div>
               </div>
             </>
           )}
         </Card>
       ))}
       {c.courses.length === 0 && <p className="text-sm" style={{ color: '#94A3B8' }}>No courses added yet — add your first course below.</p>}
 
       <Card className="p-4">
         <p className="text-sm font-bold mb-3">Add a course</p>
         <div className="grid md:grid-cols-2 gap-3">
           <TInput placeholder="Course name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
           <TInput placeholder="Degree (e.g. B.Tech)" value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} />
           <TInput placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
           <TInput placeholder="Duration (e.g. 4 years)" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} />
           <TInput placeholder="Eligibility" value={form.eligibility} onChange={(e) => setForm({ ...form, eligibility: e.target.value })} />
           <TInput placeholder="Entrance exam" value={form.exam} onChange={(e) => setForm({ ...form, exam: e.target.value })} />
           <TInput placeholder="Sanctioned intake" value={form.seatsTotal} onChange={(e) => setForm({ ...form, seatsTotal: e.target.value.replace(/\D/g, '') })} />
           <TInput placeholder="Tuition fee (₹/yr)" value={form.tuition} onChange={(e) => setForm({ ...form, tuition: e.target.value.replace(/\D/g, '') })} />
         </div>
         <Btn className="mt-3" onClick={addCourse}>Add course</Btn>
       </Card>
     </div>
   );
 }
 
 /* ─── Admission / section editor ───────────────────────────────────────────── */
 
 function SectionEditorTab({ c, section, title }: { c: CollegeDetail; section: string; title: string }) {
   const { notify } = useToast();
   const updateSection = useUpdateSection();
   const [a, setA] = useState<Record<string, string>>(() => {
     const src = c.admission as Record<string, unknown> | undefined;
     const out: Record<string, string> = {};
     if (src) {
       for (const k of Object.keys(src)) {
         const v = src[k];
         out[k] = v == null ? '' : String(v);
       }
     }
     return out;
   });
   const admissionFields = [
     ['eligibility', 'Eligibility'], ['entrance_exam', 'Entrance exam'], ['merit_criteria', 'Merit criteria'],
     ['cutoff', 'Cutoff'], ['counselling', 'Counselling'], ['required_documents', 'Required documents'],
     ['application_fee', 'Application fee'], ['selection_process', 'Selection process'], ['interview', 'Interview'],
     ['deadline', 'Deadline'], ['refund_cancellation', 'Refund/cancellation policy'],
     ['admission_cancellation_days', 'Admission cancellation window (days)'],
   ] as [string, string][];
 
   return (
     <Card className="p-4 space-y-3">
       <div className="grid md:grid-cols-2 gap-3">
         {admissionFields.map(([k, l]) => (
           <Field key={k} label={l}>
             <TInput value={a[k] || ''} onChange={(e) => setA({ ...a, [k]: e.target.value })} />
           </Field>
         ))}
       </div>
       <Btn className="!text-xs" onClick={() => updateSection.mutate({ section, data: a as Record<string, unknown> }, { onSuccess: () => notify('Saved.') })}>
         Save {title}
       </Btn>
     </Card>
   );
 }
 
 /* ─── Placement editor ─────────────────────────────────────────────────────── */
 
 function PlacementTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const updateSection = useUpdateSection();
   const [p, setP] = useState<Record<string, unknown>>(() => {
     const src = c.placement as Record<string, unknown> | undefined;
     return src ? { ...src } : {};
   });
   const stats = [
     ['percentage', 'Placement %'], ['avg_package', 'Average package (₹)'], ['median_package', 'Median package (₹)'],
     ['highest_package', 'Highest package (₹)'], ['lowest_package', 'Lowest package (₹)'],
     ['students_placed', 'Students placed'], ['year', 'Placement year'],
   ] as [string, string][];
   const training = [
     ['training_mock_interviews', 'Mock interviews'], ['training_resume_support', 'Resume support'],
     ['training_aptitude', 'Aptitude training'], ['training_soft_skills', 'Soft skills training'],
     ['training_industry_interaction', 'Industry interaction'],
   ] as [string, string][];
   const recruiters = Array.isArray(p.recruiters) ? (p.recruiters as string[]).join(', ') : '';
 
   return (
     <Card className="p-4 space-y-3">
       <div className="grid md:grid-cols-3 gap-3">
         {stats.map(([k, l]) => (
           <Field key={k} label={l}>
             <TInput value={p[k] == null ? '' : String(p[k])} onChange={(e) => setP({ ...p, [k]: e.target.value })} />
           </Field>
         ))}
       </div>
       <Field label="Recruiters (comma separated)">
         <TInput
           value={recruiters}
           onChange={(e) => setP({ ...p, recruiters: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
         />
       </Field>
       <p className="text-xs font-semibold pt-2" style={{ color: T.midnight }}>Placement training offered</p>
       <div className="flex flex-wrap gap-3">
         {training.map(([k, l]) => (
           <label key={k} className="flex items-center gap-1.5 text-xs">
             <input type="checkbox" checked={!!p[k]} onChange={(e) => setP({ ...p, [k]: e.target.checked })} /> {l}
           </label>
         ))}
       </div>
       <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'placement', data: p }, { onSuccess: () => notify('Saved.') })}>
         Save placement data
       </Btn>
     </Card>
   );
 }
 
 /* ─── Startup editor ───────────────────────────────────────────────────────── */
 
 function StartupTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const updateSection = useUpdateSection();
   const [s, setS] = useState<Record<string, unknown>>(() => {
     const src = c.startup_flags as Record<string, unknown> | undefined;
     return src ? { ...src } : { available: 'not_provided' };
   });
   const keys = [
     ['incubation', 'Incubation centre'], ['lab', 'Innovation lab'], ['eCell', 'Entrepreneurship cell'],
     ['mentorship', 'Startup mentorship'], ['funding', 'Funding guidance'], ['hackathons', 'Hackathons'],
     ['programs', 'Innovation programs'], ['collaboration', 'Industry collaboration'],
   ] as [string, string][];
   return (
     <Card className="p-4 space-y-3">
       <Field label="Startup &amp; innovation support">
         <TSelect value={String(s.available || 'not_provided')} onChange={(e) => setS({ ...s, available: e.target.value })}>
           <option value="not_provided">Information Not Provided</option>
           <option value="available">Available</option>
           <option value="not_available">Not Available</option>
         </TSelect>
       </Field>
       {s.available === 'available' && (
         <div className="flex flex-wrap gap-3">
           {keys.map(([k, l]) => (
             <label key={k} className="flex items-center gap-1.5 text-xs">
               <input type="checkbox" checked={!!s[k]} onChange={(e) => setS({ ...s, [k]: e.target.checked })} /> {l}
             </label>
           ))}
         </div>
       )}
       <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'startup', data: s }, { onSuccess: () => notify('Saved.') })}>
         Save
       </Btn>
     </Card>
   );
 }
 
 /* ─── Career editor ────────────────────────────────────────────────────────── */
 
 function CareerTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const updateSection = useUpdateSection();
   const [s, setS] = useState<Record<string, unknown>>(() => {
     const src = c.career_flags as Record<string, unknown> | undefined;
     return src ? { ...src } : {};
   });
   const keys = [
     ['counselling', 'Career counselling'], ['higherStudies', 'Higher studies guidance'],
     ['examSupport', 'Competitive exam support'], ['internshipAssistance', 'Internship assistance'],
     ['industryProjects', 'Industry projects'], ['alumniNetwork', 'Alumni network'],
   ] as [string, string][];
   return (
     <Card className="p-4 space-y-3">
       <p className="text-sm font-bold">Career support</p>
       <div className="flex flex-wrap gap-3">
         {keys.map(([k, l]) => (
           <label key={k} className="flex items-center gap-1.5 text-xs">
             <input type="checkbox" checked={!!s[k]} onChange={(e) => setS({ ...s, [k]: e.target.checked })} /> {l}
           </label>
         ))}
       </div>
       <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'career', data: s }, { onSuccess: () => notify('Saved.') })}>
         Save
       </Btn>
     </Card>
   );
 }
 
 /* ─── Hostel editor ────────────────────────────────────────────────────────── */
 
 const HOSTEL_AMENITIES = ['Wi-Fi', 'Study room', 'Common room', 'CCTV', '24x7 Security', 'Resident warden', 'Medical support on-call', 'Laundry'];
 const ROOM_TYPES = ['1-seater', '2-seater', '3-seater', '4-seater'];
 
 function HostelTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const updateSection = useUpdateSection();
   const h = c.hostel || ({} as NonNullable<CollegeDetail['hostel']>);
   const [form, setForm] = useState<Record<string, unknown>>({
     boys_available: !!h.boys_available,
     boys_capacity: h.boys_capacity ?? '',
     boys_room_types: h.boys_room_types || [],
     girls_available: !!h.girls_available,
     girls_capacity: h.girls_capacity ?? '',
     girls_room_types: h.girls_room_types || [],
     fee: h.fee ?? '',
     deposit: h.deposit ?? '',
     mess_fee: h.mess_fee ?? '',
     curfew: h.curfew || '',
     visitor_rules: h.visitor_rules || '',
     distance_from_academic: h.distance_from_academic || '',
     amenities: h.amenities || [],
   });
 
   function toggleAmenity(a: string) {
     const list = (form.amenities as string[]) || [];
     setForm({ ...form, amenities: list.includes(a) ? list.filter((x) => x !== a) : [...list, a] });
   }
   function toggleRoom(gender: 'boys_room_types' | 'girls_room_types', t: string) {
     const list = (form[gender] as string[]) || [];
     setForm({ ...form, [gender]: list.includes(t) ? list.filter((x) => x !== t) : [...list, t] });
   }
 
   return (
     <Card className="p-4 space-y-3">
       <div className="grid md:grid-cols-2 gap-3">
         <Field label="Boys hostel available">
           <TSelect value={form.boys_available ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, boys_available: e.target.value === 'yes' })}>
             <option value="no">No</option>
             <option value="yes">Yes</option>
           </TSelect>
         </Field>
         <Field label="Girls hostel available">
           <TSelect value={form.girls_available ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, girls_available: e.target.value === 'yes' })}>
             <option value="no">No</option>
             <option value="yes">Yes</option>
           </TSelect>
         </Field>
         <Field label="Boys capacity"><TInput value={String(form.boys_capacity ?? '')} onChange={(e) => setForm({ ...form, boys_capacity: e.target.value })} /></Field>
         <Field label="Girls capacity"><TInput value={String(form.girls_capacity ?? '')} onChange={(e) => setForm({ ...form, girls_capacity: e.target.value })} /></Field>
         <Field label="Hostel fee (₹/yr)"><TInput value={String(form.fee ?? '')} onChange={(e) => setForm({ ...form, fee: e.target.value })} /></Field>
         <Field label="Security deposit"><TInput value={String(form.deposit ?? '')} onChange={(e) => setForm({ ...form, deposit: e.target.value })} /></Field>
         <Field label="Mess fee"><TInput value={String(form.mess_fee ?? '')} onChange={(e) => setForm({ ...form, mess_fee: e.target.value })} /></Field>
         <Field label="Curfew"><TInput value={String(form.curfew ?? '')} onChange={(e) => setForm({ ...form, curfew: e.target.value })} /></Field>
         <Field label="Visitor rules"><TInput value={String(form.visitor_rules ?? '')} onChange={(e) => setForm({ ...form, visitor_rules: e.target.value })} /></Field>
         <Field label="Distance from academic block"><TInput value={String(form.distance_from_academic ?? '')} onChange={(e) => setForm({ ...form, distance_from_academic: e.target.value })} /></Field>
       </div>
 
       <div className="grid md:grid-cols-2 gap-3">
         <div>
           <p className="text-xs font-semibold mb-2" style={{ color: T.midnight }}>Boys room types</p>
           <div className="flex flex-wrap gap-3">
             {ROOM_TYPES.map((t) => (
               <label key={t} className="flex items-center gap-1.5 text-xs">
                 <input type="checkbox" checked={((form.boys_room_types as string[]) || []).includes(t)} onChange={() => toggleRoom('boys_room_types', t)} /> {t}
               </label>
             ))}
           </div>
         </div>
         <div>
           <p className="text-xs font-semibold mb-2" style={{ color: T.midnight }}>Girls room types</p>
           <div className="flex flex-wrap gap-3">
             {ROOM_TYPES.map((t) => (
               <label key={t} className="flex items-center gap-1.5 text-xs">
                 <input type="checkbox" checked={((form.girls_room_types as string[]) || []).includes(t)} onChange={() => toggleRoom('girls_room_types', t)} /> {t}
               </label>
             ))}
           </div>
         </div>
       </div>
 
       <p className="text-xs font-semibold" style={{ color: T.midnight }}>Amenities</p>
       <div className="flex flex-wrap gap-3">
         {HOSTEL_AMENITIES.map((a) => (
           <label key={a} className="flex items-center gap-1.5 text-xs">
             <input type="checkbox" checked={((form.amenities as string[]) || []).includes(a)} onChange={() => toggleAmenity(a)} /> {a}
           </label>
         ))}
       </div>
 
       <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'hostel', data: form }, { onSuccess: () => notify('Saved.') })}>
         Save hostel
       </Btn>
     </Card>
   );
 }
 
 /* ─── Food editor ──────────────────────────────────────────────────────────── */
 
 const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
 const MEALS = ['breakfast', 'lunch', 'snacks', 'dinner'];
 const FOOD_OPTIONS = ['Vegetarian', 'Non-Vegetarian', 'Egg', 'Jain', 'Regional options', 'Special dietary options'];
 
 function FoodTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const saveFoodMenu = useSaveFoodMenu();
   const updateSection = useUpdateSection();
   const [day, setDay] = useState('Monday');
   const [menu, setMenu] = useState<Record<string, string>>(() => {
     const row = (c.food?.menu || []).find((m) => m.day === 'Monday');
     return row ? { breakfast: row.breakfast || '', lunch: row.lunch || '', snacks: row.snacks || '', dinner: row.dinner || '' } : { breakfast: '', lunch: '', snacks: '', dinner: '' };
   });
   const [options, setOptions] = useState<string[]>(c.food?.options || []);
 
   function toggleOpt(o: string) {
     setOptions(options.includes(o) ? options.filter((x) => x !== o) : [...options, o]);
   }
   function saveDay() {
     saveFoodMenu.mutate({ day, data: menu as Record<string, unknown> }, { onSuccess: () => notify(`Save ${day} menu.`) });
   }
 
   return (
     <Card className="p-4 space-y-3">
       <Field label="Day">
         <TSelect value={day} onChange={(e) => setDay(e.target.value)}>
           {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
         </TSelect>
       </Field>
       <div className="grid md:grid-cols-2 gap-3">
         {MEALS.map((m) => (
           <Field key={m} label={m.charAt(0).toUpperCase() + m.slice(1)}>
             <TInput value={menu[m] || ''} onChange={(e) => setMenu({ ...menu, [m]: e.target.value })} />
           </Field>
         ))}
       </div>
       <p className="text-xs font-semibold" style={{ color: T.midnight }}>Food options</p>
       <div className="flex flex-wrap gap-3">
         {FOOD_OPTIONS.map((o) => (
           <label key={o} className="flex items-center gap-1.5 text-xs">
             <input type="checkbox" checked={options.includes(o)} onChange={() => toggleOpt(o)} /> {o}
           </label>
         ))}
       </div>
       <div className="flex gap-2">
         <Btn className="!text-xs" onClick={saveDay}>Save {day} menu</Btn>
         <Btn variant="ghost" className="!text-xs" onClick={() => updateSection.mutate({ section: 'food', data: { options } }, { onSuccess: () => notify('Saved.') })}>
           Save food options
         </Btn>
       </div>
     </Card>
   );
 }
 
 /* ─── Infrastructure editor ────────────────────────────────────────────────── */
 
 const INFRA_KEYS = [
   ['library', 'Library'], ['hostel_boys', 'Boys hostel'], ['hostel_girls', 'Girls hostel'],
   ['cafeteria', 'Cafeteria'], ['sports', 'Sports'], ['gym', 'Gym'], ['auditorium', 'Auditorium'],
   ['medical', 'Medical'], ['transport', 'Transport'], ['wifi', 'Wi-Fi'],
   ['accessibility', 'Accessibility'], ['parking', 'Parking'],
 ] as [string, string][];
 
 function InfraTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const updateSection = useUpdateSection();
   const inf = c.infra || ({} as NonNullable<CollegeDetail['infra']>);
   const [form, setForm] = useState<Record<string, unknown>>({
     campus_area: inf.campus_area || '',
     buildings: inf.buildings ?? '',
     classrooms: inf.classrooms ?? '',
     labs: inf.labs ?? '',
     library: !!inf.library, hostel_boys: !!inf.hostel_boys, hostel_girls: !!inf.hostel_girls,
     cafeteria: !!inf.cafeteria, sports: !!inf.sports, gym: !!inf.gym, auditorium: !!inf.auditorium,
     medical: !!inf.medical, transport: !!inf.transport, wifi: !!inf.wifi,
     accessibility: !!inf.accessibility, parking: !!inf.parking,
   });
   return (
     <Card className="p-4 space-y-3">
       <div className="grid md:grid-cols-2 gap-3">
         <Field label="Campus area"><TInput value={String(form.campus_area ?? '')} onChange={(e) => setForm({ ...form, campus_area: e.target.value })} /></Field>
         <Field label="Buildings"><TInput value={String(form.buildings ?? '')} onChange={(e) => setForm({ ...form, buildings: e.target.value })} /></Field>
         <Field label="Classrooms"><TInput value={String(form.classrooms ?? '')} onChange={(e) => setForm({ ...form, classrooms: e.target.value })} /></Field>
         <Field label="Labs"><TInput value={String(form.labs ?? '')} onChange={(e) => setForm({ ...form, labs: e.target.value })} /></Field>
       </div>
       <p className="text-xs font-semibold" style={{ color: T.midnight }}>Facilities available</p>
       <div className="flex flex-wrap gap-3">
         {INFRA_KEYS.map(([k, l]) => (
           <label key={k} className="flex items-center gap-1.5 text-xs">
             <input type="checkbox" checked={!!form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} /> {l}
           </label>
         ))}
       </div>
       <Btn className="!text-xs" onClick={() => updateSection.mutate({ section: 'infra', data: form }, { onSuccess: () => notify('Saved.') })}>
         Save infrastructure
       </Btn>
     </Card>
   );
 }
 
 /* ─── Applications (review) ────────────────────────────────────────────────── */
 
 function ApplicationsTab() {
   const { notify } = useToast();
   const { data, isLoading } = useCollegeApplications();
   const change = useChangeApplicationStatus();
   const apps = data?.applications || [];
 
   function changeStatus(id: string, status: string) {
     change.mutate({ id, status }, { onSuccess: () => notify(`Application updated to ${STATUS_LABEL[status]}.`) });
   }
 
   if (isLoading) return <p className="text-sm" style={{ color: C.faint }}>Loading applications…</p>;
 
   if (apps.length === 0) {
     return <p className="text-sm" style={{ color: '#94A3B8' }}>No applications submitted yet.</p>;
   }
 
   return (
     <div className="space-y-3">
       {apps.map((a) => {
         const sla = a.sla;
         return (
           <Card key={a.id} className="p-4">
             <div className="flex items-center justify-between flex-wrap gap-2">
               <div>
                 <p className="font-semibold text-sm">{a.student_name}</p>
                 <p className="text-xs" style={{ color: '#475569' }}>
                   {a.course_name} · {a.documents_count} docs · Mobile: {maskMobile(a.student_mobile)}
                 </p>
               </div>
               <div className="flex items-center gap-2">
                 {sla && (
                   <Pill color={sla.overdue ? '#E11D48' : T.copper}>
                     {sla.overdue
                       ? `⚠ SLA overdue (${sla.hours_elapsed}h)`
                       : `${Math.max(0, sla.hours_remaining)}h left to review`}
                   </Pill>
                 )}
                 <Pill color={STATUS_COLOR[a.status]}>{STATUS_LABEL[a.status] || a.status}</Pill>
               </div>
             </div>
             <div className="flex flex-wrap gap-2 mt-3">
               {a.status === 'submitted' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'under_review')}>Start review</Btn>}
               {a.status === 'under_review' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'document_verification')}>Verify documents</Btn>}
               {a.status === 'document_verification' && (
                 <>
                   <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'shortlisted')}>Shortlist</Btn>
                   <Btn variant="outline" tone="copper" className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'correction_required')}>Request correction</Btn>
                 </>
               )}
               {a.status === 'correction_required' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'document_verification')}>Mark corrected</Btn>}
               {a.status === 'shortlisted' && <Btn className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'offer')}>Issue offer</Btn>}
               {a.status !== 'confirmed' && a.status !== 'rejected' && (
                 <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => changeStatus(a.id, 'rejected')}>Reject</Btn>
               )}
             </div>
           </Card>
         );
       })}
     </div>
   );
 }
 
 /* ─── Seats editor ─────────────────────────────────────────────────────────── */
 
 function SeatsTab({ c }: { c: CollegeDetail }) {
   const { notify } = useToast();
   const actions = useCourseActions();
   if (c.courses.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No courses added yet — add courses first.</p>;
   return (
     <div className="space-y-3">
       {c.courses.map((co) => (
         <SeatsRow key={co.id} co={co} onSave={(data) => actions.seats.mutate({ id: co.id, data }, { onSuccess: () => notify(`Seats for ${co.name} updated.`) })} />
       ))}
     </div>
   );
 }
 
 function SeatsRow({ co, onSave }: { co: CourseDetail; onSave: (data: Record<string, unknown>) => void }) {
   const [total, setTotal] = useState(String(co.seats_total));
   const [remaining, setRemaining] = useState(String(co.seats_remaining));
   const [status, setStatus] = useState(co.seat_status);
   return (
     <Card className="p-4">
       <p className="font-semibold text-sm mb-3">{co.name}</p>
       <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
         <Field label="Total seats"><TInput type="number" value={total} onChange={(e) => setTotal(e.target.value)} /></Field>
         <Field label="Remaining"><TInput type="number" value={remaining} onChange={(e) => setRemaining(e.target.value)} /></Field>
         <Field label="Status">
           <TSelect value={status} onChange={(e) => setStatus(e.target.value)}>
             <option value="live_verified">Live verified</option>
             <option value="recently_verified">Recently verified</option>
             <option value="information_only">Information only</option>
           </TSelect>
         </Field>
         <Btn className="!text-xs !py-2" onClick={() => onSave({ seats_total: +total || 0, seats_remaining: +remaining || 0, seat_status: status })}>
           Save
         </Btn>
       </div>
     </Card>
   );
 }
 
 /* ─── Reviews ──────────────────────────────────────────────────────────────── */
 
 function ReviewsTab({ c, notify }: { c: CollegeDetail; notify: (m: string) => void }) {
   const reply = useReviewReply();
   const [texts, setTexts] = useState<Record<string, string>>({});
   if (c.reviews.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No reviews yet.</p>;
   return (
     <div className="space-y-3">
       {c.reviews.map((r) => (
         <Card key={r.id} className="p-4">
           <Pill color={r.status === 'approved' ? T.jade : r.status === 'hidden' ? '#94A3B8' : '#E11D48'}>{r.status}</Pill>
           <p className="text-sm mt-2">{r.text}</p>
           {r.college_response && (
             <p className="text-xs mt-2 pt-2 border-t" style={{ borderColor: C.border, color: '#475569' }}>
               <span className="font-semibold">College response: </span>{r.college_response}
             </p>
           )}
           {!r.college_response && (
             <div className="flex gap-2 mt-2">
               <TInput value={texts[r.id] || ''} onChange={(e) => setTexts({ ...texts, [r.id]: e.target.value })} placeholder="Respond to this review…" className="!text-xs" />
               <Btn className="!text-xs !py-1.5" onClick={() => { const t = (texts[r.id] || '').trim(); if (t) reply.mutate({ id: r.id, response: t }, { onSuccess: () => { notify('Reply posted.'); setTexts({ ...texts, [r.id]: '' }); } }); }}>Reply</Btn>
             </div>
           )}
         </Card>
       ))}
     </div>
   );
 }
 
 /* ─── Questions (student chats) ────────────────────────────────────────────── */
 
 function QuestionsTab() {
   const { data: chatsData } = useChats();
   const chats = chatsData?.chats || [];
   const send = useSendChat();
   const [openId, setOpenId] = useState<string | null>(null);
   const { data: msgsData } = useChatMessages(openId || undefined);
   const messages = msgsData?.messages || [];
 
   if (chats.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No student questions yet.</p>;
 
   return (
     <div className="space-y-3">
       {chats.map((ch) => (
         <Card key={ch.id} className="p-4">
           <p className="font-semibold text-sm mb-2">{ch.student_name}</p>
           {openId === ch.id ? (
             <>
               <div className="space-y-1 mb-2">
                 {messages.map((m, i) => (
                   <p key={i} className="text-xs" style={{ color: m.sender === 'college' ? T.jade : T.charcoal }}>
                     <b>{m.sender === 'college' ? 'You: ' : `${ch.student_name}: `}</b>{m.text}
                   </p>
                 ))}
               </div>
               <ChatInput onSend={(text) => send.mutate({ chatId: ch.id, text })} />
             </>
           ) : (
             <Btn variant="outline" tone="jade" className="!text-xs !py-1.5" onClick={() => setOpenId(ch.id)}>Open conversation</Btn>
           )}
         </Card>
       ))}
     </div>
   );
 }
 
 /* ─── Documents (view-only) ────────────────────────────────────────────────── */
 
 function DocumentsTab() {
   const { data } = useCollegeApplications();
   const view = useDocumentView();

(Output capped at 50 KB. Showing lines 1-1029. Use offset=1030 to continue.)