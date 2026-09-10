 // Student profile — ported from reference StudentProfile (lines 765–813).
 // 5 tabs: personal / academic / preferences / documents / applications.
 // Cascades: state→district→city, stream→degree→course, college→course.
 'use client';
 import { useEffect, useState } from 'react';
 import { useRouter, useSearchParams } from 'next/navigation';
 import { Suspense } from 'react';
 import { T, C } from '@/lib/tokens';
 import { Btn, Card, Field, TInput, TSelect, SearchSelect, GeoLocateButton, Pill } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { RoleGate } from '@/components/need-login';
 import { useAuth } from '@/lib/auth-context';
 import { useToast } from '@/lib/toast-context';
 import {
   useStudentProfile,
   useSavePersonal,
   useSaveAcademic,
   useSavePreferences,
   PersonalInfo,
   AcademicInfo,
   PreferenceInfo,
 } from '@/features/student/hooks';
 import { useApplications } from '@/features/admissions/hooks';
 import { useDocumentView } from '@/features/admissions/hooks';
 import { useCollegeDetail } from '@/hooks/use-college-detail';
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 import { STATUS_COLOR, STATUS_LABEL } from '@/lib/admissions-constants';
 import { INDIA_STATES, DISTRICTS_BY_STATE, STREAM_DEGREE_COURSE } from '@/lib/india';
 
 const TABS = ['personal', 'academic', 'preferences', 'documents', 'applications'];
 
 function ProfileBody() {
   const router = useRouter();
   const params = useSearchParams();
   const { user } = useAuth();
   const { notify } = useToast();
   const [tab, setTab] = useState(params?.get('tab') || 'personal');
 
   const { data: profileData } = useStudentProfile();
   const profile = profileData?.profile;
   const savePersonal = useSavePersonal();
   const saveAcademic = useSaveAcademic();
   const savePreferences = useSavePreferences();
 
   const [personal, setPersonal] = useState<PersonalInfo>({});
   const [academic, setAcademic] = useState<AcademicInfo>({});
   const [prefs, setPrefs] = useState<PreferenceInfo>({});
 
   useEffect(() => {
     if (profile) {
       setPersonal(profile.personal || {});
       setAcademic(profile.academic || {});
       setPrefs(profile.preferences || {});
     }
   }, [profile]);
 
   function save(section: 'personal' | 'academic' | 'preferences') {
     const mutation =
       section === 'personal' ? savePersonal : section === 'academic' ? saveAcademic : savePreferences;
     const data = section === 'personal' ? personal : section === 'academic' ? academic : prefs;
     mutation.mutate(data, {
       onSuccess: () => notify('Profile saved.'),
       onError: (err) => notify(err.message),
     });
   }
 
   // Verified colleges for the preferred-college cascade.
   const { data: collegesData } = useQuery<{ colleges: Array<{ id: string; name: string; city: string; state: string }> }>({
     queryKey: ['colleges', 'for-prefs'],
     queryFn: () => api(`/colleges?limit=100`),
   });
   const collegeOptions = (collegesData?.colleges || []).map((c) => ({
     value: c.id,
     label: `${c.name} — ${c.city}, ${c.state}`,
   }));
 
   // Preferred college's courses cascade.
   const { data: prefCollege } = useCollegeDetail(prefs.college_id || '');
   const prefCourseOptions = ((prefCollege?.courses || []).filter((co) => !co.archived) || []).map(
     (co) => ({ value: co.name, label: co.name }),
   );
 
   return (
     <div className="max-w-3xl mx-auto px-5 py-8">
       <h1 className="text-2xl font-bold mb-1" style={{ color: T.midnight }}>
         My Profile
       </h1>
       <p className="text-sm mb-5" style={{ color: C.body }}>
         {user?.name} · {user?.email} · Student ID:{' '}
         <span className="font-mono font-semibold" style={{ color: T.midnight }}>
           {user?.student_id || '—'}
         </span>
       </p>
 
       <div className="flex gap-2 mb-6 border-b overflow-x-auto" style={{ borderColor: C.border }}>
         {TABS.map((t) => (
           <button
             key={t}
             onClick={() => setTab(t)}
             className="px-3 py-2 text-sm font-semibold capitalize whitespace-nowrap"
             style={{
               color: tab === t ? T.jade : C.faint,
               borderBottom: tab === t ? `2px solid ${T.jade}` : '2px solid transparent',
             }}
           >
             {t}
           </button>
         ))}
       </div>
 
       {/* Personal tab */}
       {tab === 'personal' && (
         <Card className="p-5 space-y-3">
           <GeoLocateButton
             onResolve={(loc) => setPersonal({ ...personal, ...loc })}
           />
           <div className="grid md:grid-cols-2 gap-3">
             <Field label="Date of birth">
               <TInput
                 type="date"
                 value={personal.dob || ''}
                 onChange={(e) => setPersonal({ ...personal, dob: e.target.value })}
               />
             </Field>
             <Field label="Gender (optional)">
               <TSelect
                 value={personal.gender || ''}
                 onChange={(e) => setPersonal({ ...personal, gender: e.target.value })}
               >
                 {['', 'Male', 'Female', 'Other', 'Prefer not to say'].map((g) => (
                   <option key={g} value={g}>
                     {g || 'Select'}
                   </option>
                 ))}
               </TSelect>
             </Field>
             <Field label="Address">
               <TInput
                 value={personal.address || ''}
                 onChange={(e) => setPersonal({ ...personal, address: e.target.value })}
               />
             </Field>
             <Field label="Country">
               <TSelect value="India" disabled>
                 <option>India</option>
               </TSelect>
             </Field>
             <Field label="State">
               <SearchSelect
                 options={INDIA_STATES.map((s) => ({ value: s, label: s }))}
                 value={personal.state}
                 onChange={(v) => setPersonal({ ...personal, state: v, city: '' })}
                 placeholder="Search state…"
               />
             </Field>
             <Field label="District">
               {DISTRICTS_BY_STATE[personal.state || ''] ? (
                 <SearchSelect
                   options={DISTRICTS_BY_STATE[personal.state || ''].map((d) => ({ value: d, label: d }))}
                   value={personal.district}
                   onChange={(v) => setPersonal({ ...personal, district: v, city: '' })}
                   placeholder="Search district…"
                   disabled={!personal.state}
                   emptyText="No districts available yet."
                 />
               ) : (
                 <TInput
                   value={personal.district || ''}
                   disabled={!personal.state}
                   onChange={(e) => setPersonal({ ...personal, district: e.target.value })}
                   placeholder={personal.state ? 'Type your district' : 'Select a state first'}
                 />
               )}
             </Field>
             <Field label="City / Town">
               <TInput
                 value={personal.city || ''}
                 onChange={(e) => setPersonal({ ...personal, city: e.target.value })}
               />
             </Field>
             <Field label="PIN code">
               <TInput
                 value={personal.pin || ''}
                 onChange={(e) => setPersonal({ ...personal, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
               />
             </Field>
           </div>
           <Btn onClick={() => save('personal')}>Save personal details</Btn>
         </Card>
       )}
 
       {/* Academic tab */}
       {tab === 'academic' && (
         <Card className="p-5 space-y-3">
           <div className="grid md:grid-cols-2 gap-3">
             <Field label="10th percentage (%)">
               <TInput
                 type="number"
                 min={0}
                 max={100}
                 value={academic.tenth || ''}
                 onChange={(e) => setAcademic({ ...academic, tenth: e.target.value })}
               />
             </Field>
             <Field label="10th passing year">
               <TInput
                 value={academic.tenth_year || ''}
                 onChange={(e) =>
                   setAcademic({ ...academic, tenth_year: e.target.value.replace(/\D/g, '').slice(0, 4) })
                 }
               />
             </Field>
             <Field label="12th percentage (%)">
               <TInput
                 type="number"
                 min={0}
                 max={100}
                 value={academic.twelfth || ''}
                 onChange={(e) => setAcademic({ ...academic, twelfth: e.target.value })}
               />
             </Field>
             <Field label="12th passing year">
               <TInput
                 value={academic.twelfth_year || ''}
                 onChange={(e) =>
                   setAcademic({ ...academic, twelfth_year: e.target.value.replace(/\D/g, '').slice(0, 4) })
                 }
               />
             </Field>
             <Field label="Diploma (if any)">
               <TInput
                 value={academic.diploma || ''}
                 onChange={(e) => setAcademic({ ...academic, diploma: e.target.value })}
               />
             </Field>
             <Field label="Degree (if any)">
               <TInput
                 value={academic.degree || ''}
                 onChange={(e) => setAcademic({ ...academic, degree: e.target.value })}
               />
             </Field>
             <Field label="Entrance exam">
               <TInput
                 value={academic.entrance_exam || ''}
                 onChange={(e) => setAcademic({ ...academic, entrance_exam: e.target.value })}
               />
             </Field>
             <Field label="Entrance exam marks/rank">
               <TInput
                 value={academic.marks || ''}
                 onChange={(e) => setAcademic({ ...academic, marks: e.target.value })}
               />
             </Field>
           </div>
           <Btn onClick={() => save('academic')}>Save academic details</Btn>
         </Card>
       )}
 
       {/* Preferences tab */}
       {tab === 'preferences' && (
         <Card className="p-5 space-y-4">
           <div>
             <p className="text-xs font-semibold mb-2" style={{ color: T.midnight }}>
               Academic interest
             </p>
             <div className="grid md:grid-cols-3 gap-3">
               <Field label="Preferred stream">
                 <SearchSelect
                   options={Object.keys(STREAM_DEGREE_COURSE).map((s) => ({ value: s, label: s }))}
                   value={prefs.stream}
                   onChange={(v) => setPrefs({ ...prefs, stream: v, degree: '', interest_course: '' })}
                   placeholder="Search stream…"
                 />
               </Field>
               <Field label="Preferred degree">
                 {prefs.stream ? (
                   <SearchSelect
                     options={(STREAM_DEGREE_COURSE[prefs.stream]?.degrees || []).map((d) => ({ value: d, label: d }))}
                     value={prefs.degree}
                     onChange={(v) => setPrefs({ ...prefs, degree: v, interest_course: '' })}
                     placeholder="Search degree…"
                   />
                 ) : (
                   <p className="text-xs italic py-2.5" style={{ color: C.faint }}>
                     Select a stream first.
                   </p>
                 )}
               </Field>
               <Field label="Preferred course/specialization">
                 {prefs.stream ? (
                   <SearchSelect
                     options={(STREAM_DEGREE_COURSE[prefs.stream]?.courses || []).map((c) => ({ value: c, label: c }))}
                     value={prefs.interest_course}
                     onChange={(v) => setPrefs({ ...prefs, interest_course: v })}
                     placeholder="Search course…"
                   />
                 ) : (
                   <p className="text-xs italic py-2.5" style={{ color: C.faint }}>
                     Select a stream first.
                   </p>
                 )}
               </Field>
             </div>
           </div>
           <div>
             <p
               className="text-xs font-semibold mb-2 pt-2 border-t"
               style={{ color: T.midnight, borderColor: C.border }}
             >
               A specific college you&apos;re eyeing (optional)
             </p>
             <div className="grid md:grid-cols-2 gap-3">
               <Field label="Preferred college">
                 <SearchSelect
                   options={collegeOptions}
                   value={prefs.college_id}
                   onChange={(v) => setPrefs({ ...prefs, college_id: v, course: '' })}
                   placeholder="Search college…"
                   emptyText="No colleges available yet."
                 />
               </Field>
               <Field label="Preferred course at that college">
                 {prefs.college_id ? (
                   <SearchSelect
                     options={prefCourseOptions}
                     value={prefs.course}
                     onChange={(v) => setPrefs({ ...prefs, course: v })}
                     placeholder="Search course…"
                     emptyText="No courses available for this college yet."
                   />
                 ) : (
                   <p className="text-xs italic py-2.5" style={{ color: C.faint }}>
                     Select a college to see available courses.
                   </p>
                 )}
               </Field>
             </div>
           </div>
           <div
             className="grid md:grid-cols-2 gap-3 pt-2 border-t"
             style={{ borderColor: C.border }}
           >
             <Field label="Budget (per year)">
               <TInput
                 value={prefs.budget || ''}
                 onChange={(e) => setPrefs({ ...prefs, budget: e.target.value })}
               />
             </Field>
             <Field label="Hostel preference">
               <TSelect
                 value={prefs.hostel || ''}
                 onChange={(e) => setPrefs({ ...prefs, hostel: e.target.value })}
               >
                 {['', 'Required', 'Not required', 'No preference'].map((o) => (
                   <option key={o} value={o}>
                     {o || 'Select'}
                   </option>
                 ))}
               </TSelect>
             </Field>
             <Field label="Placement priority">
               <TSelect
                 value={prefs.placement || ''}
                 onChange={(e) => setPrefs({ ...prefs, placement: e.target.value })}
               >
                 {['', 'Very important', 'Somewhat important', 'Not a priority'].map((o) => (
                   <option key={o} value={o}>
                     {o || 'Select'}
                   </option>
                 ))}
               </TSelect>
             </Field>
             <Field label="Study mode">
               <TSelect
                 value={prefs.study_mode || 'Full-time'}
                 onChange={(e) => setPrefs({ ...prefs, study_mode: e.target.value })}
               >
                 {['Full-time', 'Part-time', 'Distance'].map((o) => (
                   <option key={o} value={o}>
                     {o}
                   </option>
                 ))}
               </TSelect>
             </Field>
             <Field label="Career interests">
               <TInput
                 value={prefs.career_interests || ''}
                 onChange={(e) => setPrefs({ ...prefs, career_interests: e.target.value })}
               />
             </Field>
           </div>
           <Btn onClick={() => save('preferences')}>Save preferences</Btn>
         </Card>
       )}
 
       {/* Documents tab */}
       {tab === 'documents' && <StudentDocsTab />}
 
       {/* Applications tab */}
       {tab === 'applications' && <StudentAppsTab />}
     </div>
   );
 }
 
 // Documents tab — all uploaded documents across applications (reference L814–817).
 function StudentDocsTab() {
   const viewDoc = useDocumentView();
   const { notify } = useToast();
   const { data: appsData } = useApplications();
   const apps = appsData?.applications || [];
 
   // Fetch documents for each application.
   const [docs, setDocs] = useState<Array<{ id: string; name: string; status: string; college: string }>>([]);
   useEffect(() => {
     (async () => {
       const all: Array<{ id: string; name: string; status: string; college: string }> = [];
       for (const a of apps) {
         try {
           const res = await api<{ documents: Array<{ id: string; name: string; status: string }> }>(
             `/applications/${a.id}/documents`,
           );
           res.documents.forEach((d) => all.push({ ...d, college: a.college_name }));
         } catch {
           // Skip apps whose documents are unavailable.
         }
       }
       setDocs(all);
     })();
   }, [apps]);
 
   if (docs.length === 0) {
     return (
       <p className="text-sm" style={{ color: C.faint }}>
         No documents uploaded yet — upload during an application.
       </p>
     );
   }
 
   return (
     <div className="space-y-2">
       {docs.map((d) => (
         <Card key={d.id} className="p-4 flex items-center justify-between">
           <div className="flex items-center gap-3">
             <I.File size={18} color={T.jade} />
             <div>
               <p className="text-sm font-medium">{d.name}</p>
               <p className="text-xs" style={{ color: C.faint }}>
                 {d.college}
               </p>
             </div>
           </div>
           <div className="flex items-center gap-3">
             <button
               onClick={() =>
                 viewDoc.mutate(d.id, {
                   onSuccess: (res) => window.open(res.url, '_blank'),
                   onError: (err) => notify(err.message),
                 })
               }
               className="text-xs underline font-medium"
               style={{ color: T.jade }}
             >
               View
             </button>
             <Pill color={d.status === 'verified' ? T.jade : d.status === 'rejected' ? C.danger : T.copper}>
               {d.status}
             </Pill>
           </div>
         </Card>
       ))}
     </div>
   );
 }
 
 // Applications tab — status list linking to /applications (reference L807–811).
 function StudentAppsTab() {
   const router = useRouter();
   const { data: appsData } = useApplications();
   const apps = appsData?.applications || [];
 
   return (
     <div className="space-y-2">
       {apps.map((a) => (
         <Card
           key={a.id}
           className="p-4 flex items-center justify-between cursor-pointer"
           onClick={() => router.push(`/applications?focus=${a.id}`)}
         >
           <p className="font-semibold text-sm">{a.college_name}</p>
           <Pill color={STATUS_COLOR[a.status]}>{STATUS_LABEL[a.status]}</Pill>
         </Card>
       ))}
       {apps.length === 0 && (
         <p className="text-sm" style={{ color: C.faint }}>
           No applications yet.
         </p>
       )}
     </div>
   );
 }
 
 export default function ProfilePage() {
   return (
     <RoleGate role="student">
       <Suspense fallback={null}>
         <ProfileBody />
       </Suspense>
     </RoleGate>
   );
 }

(End of file - total 511 lines)