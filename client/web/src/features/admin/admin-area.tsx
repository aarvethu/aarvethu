 // features/admin/admin-area.tsx — the AARVETHU Super Admin console (reference
 // AdminArea L1409–1497): 9 tabs (overview, students, colleges, applications,
 // payments, reviews, questions, analytics, auditlogs), global
 // search, suspend / raise-question / college-detail modals.
 // Admin-role only (reference dispatch: role === "admin" → AdminArea).
 // Reviews/questions reuse shared panels — single source, no duplication (§6.3a).
 'use client';
import { useState } from 'react';
import { useRoleGate } from '@/components/need-login';
import { useTabParam } from '@/lib/use-tab-param';
 import {
   useAdminOverview, useAdminFunnel, useAdminRecentApps, useAdminColleges,
   useAdminStudents, useAdminApplications, useAdminPayments, useAdminRefunds,
   useAdminCollegeDetail, useAdminAuditLog, useAdminSearch, useAdminReviews,
   useVerifyCollege, useCorrectCollege, useSuspendCollege, useSuspendStudent,
   useRaiseQuestion, useDecideRefund, AdminAppRow, AdminPaymentRow, AdminRefundRow, AdminCollegeDetail,
 } from './hooks';
 import { TicketsPanel, ReviewModerationPanel } from '@/features/shared/shared-panels';
 import { useSupportTickets } from '../support/hooks';
 import { Card, Btn, Modal, TInput } from '@/components/ui';
 import { I } from '@/components/ui/icons';
 import { StudentBadge, studentStatusVariant } from '@/components/ui/student-feedback';
  import { T, C } from '@/lib/tokens';
 import { STATUS_LABEL, COLLEGE_STATUS_LABEL, fmtMoney } from '@/lib/admissions-constants';
 import { LuminaPageShell } from '@/components/ui/student-page-shell';
 import { PastelStatTile } from '@/components/ui/student-stats';
 
 const TABS = ['overview', 'students', 'colleges', 'applications', 'payments', 'reviews', 'questions', 'analytics', 'auditlogs'] as const;
 const TAB_LABEL: Record<string, string> = { auditlogs: 'Audit Logs' };
 const FUNNEL_STAGES = ['submitted', 'under_review', 'shortlisted', 'offer', 'confirmed'];
 
export function AdminArea() {
  const gate = useRoleGate('admin');
  const queryEnabled = gate.user?.role === 'admin';
  // ?tab= is the single source of truth — the role-shell sidebar (navMode
  // 'tab') pushes ?tab=<id>, and the in-page tab bar writes the same param.
  const { active: tab, setTab } = useTabParam(TABS, 'overview');
  const [globalQ, setGlobalQ] = useState('');
 
   // Modals
   const [suspendTarget, setSuspendTarget] = useState<{ type: string; email?: string; id?: string } | null>(null);
   const [suspendReason, setSuspendReason] = useState('');
   const [questionTarget, setQuestionTarget] = useState<{ type: string; email: string } | null>(null);
   const [questionText, setQuestionText] = useState('');
   const [detailTarget, setDetailTarget] = useState<string | null>(null);
   const [showBank, setShowBank] = useState(false);
   const [correctionTarget, setCorrectionTarget] = useState<{ id: string; name: string } | null>(null);
   const [correctionNote, setCorrectionNote] = useState('');
 
   // Data
   const { data: overview } = useAdminOverview(queryEnabled);
   const { data: funnel } = useAdminFunnel(queryEnabled);
   const { data: recent } = useAdminRecentApps(queryEnabled);
   const { data: colleges } = useAdminColleges(queryEnabled);
   const { data: students } = useAdminStudents(queryEnabled);
   const { data: applications } = useAdminApplications(queryEnabled);
   const { data: payments } = useAdminPayments(queryEnabled);
   const { data: refunds } = useAdminRefunds(queryEnabled);
   const { data: audit } = useAdminAuditLog(queryEnabled);
   const { data: supportTickets } = useSupportTickets(queryEnabled);
   const { data: reviews } = useAdminReviews(queryEnabled);
   const { data: globalResults } = useAdminSearch(globalQ, queryEnabled);
 
   const verifyCollege = useVerifyCollege();
   const correctCollege = useCorrectCollege();
   const suspendCollege = useSuspendCollege();
   const suspendStudent = useSuspendStudent();
   const raiseQuestion = useRaiseQuestion();
   const decideRefund = useDecideRefund();
 
   const pendingColleges = colleges?.colleges.filter(
     (c) => c.partner_status === 'submitted' || c.partner_status === 'under_verification'
   ) || [];
   const openTickets = (supportTickets?.tickets || []).filter((t) => t.status === 'open').length;
   const reportCount = (reviews?.reviews || []).filter((r) => r.status === 'reported').length;
   const verifiedCount = overview?.verified_colleges ?? 0;
   const totalColleges = overview?.total_colleges ?? 0;
   const verificationRate = totalColleges ? Math.round((100 * verifiedCount) / totalColleges) : 0;
 
   // RefundRequestsPanel (reference L1383–1398)
   const refundRows: AdminRefundRow[] = refunds?.refund_requests || [];
   const setRefundStatus = (id: string, decision: string) => decideRefund.mutate({ id, decision });
 
   const tabTitle = (t: string) => (t === 'auditlogs' ? 'Audit Logs' : t);

   if (!gate.ready) return gate.gateNode;
 
   return (
      <LuminaPageShell>
       <h1 className="text-2xl font-bold mb-1" style={{ color: T.trust }}>
         AARVETHU Super Admin
       </h1>
       <p className="text-sm mb-4" style={{ color: C.body }}>
         Full platform oversight — {gate.user?.name}
       </p>
 
       {/* Global search (reference L1449–1455) */}
       <div className="mb-5">
         <TInput
           value={globalQ}
           onChange={(e) => setGlobalQ(e.target.value)}
           placeholder="Global search — student, college, application ID, course…"
         />
         {globalQ.trim() && globalResults && (
           <Card className="p-3 mt-2 text-xs space-y-2">
             {globalResults.students.length > 0 && (
               <p><b>Students: </b>{globalResults.students.map((s) => s.name).join(', ')}</p>
             )}
             {globalResults.colleges.length > 0 && (
               <p><b>Colleges: </b>{globalResults.colleges.map((c) => c.name).join(', ')}</p>
             )}
             {globalResults.applications.length > 0 && (
               <p><b>Applications: </b>{globalResults.applications.map((a) => a.id).join(', ')}</p>
             )}
             {globalResults.courses.length > 0 && (
               <p><b>Courses: </b>{globalResults.courses.map((c) => `${c.name} (${c.college})`).join(', ')}</p>
             )}
             {globalResults.students.length === 0 && globalResults.colleges.length === 0 &&
               globalResults.applications.length === 0 && globalResults.courses.length === 0 && (
                 <p style={{ color: C.faint }}>No matches.</p>
               )}
           </Card>
         )}
       </div>
 
       {/* Tabs (reference L1454–1455) */}
       <div className="flex gap-2 mb-6 border-b overflow-x-auto" style={{ borderColor: C.border }}>
         {TABS.map((t) => (
           <button
             key={t}
             onClick={() => setTab(t)}
             className="px-3 py-2 text-sm font-semibold capitalize whitespace-nowrap flex items-center gap-1.5"
             style={{
               color: tab === t ? T.growth : C.faint,
               borderBottom: tab === t ? `2px solid ${T.growth}` : '2px solid transparent',
             }}
           >
             {tabTitle(t)}
             {t === 'colleges' && pendingColleges.length > 0 && (
               <span
                 className="w-5 h-5 rounded-full text-[10px] flex items-center justify-center font-bold"
                 style={{ background: '#E11D48', color: '#fff' }}
               >
                 {pendingColleges.length}
               </span>
             )}
           </button>
         ))}
       </div>
 
       {/* Pending-verification banner (reference L1455) */}
       {pendingColleges.length > 0 && tab === 'overview' && (
         <button
           onClick={() => setTab('colleges')}
           className="w-full text-left rounded-xl p-3 mb-4 flex items-center gap-2"
           style={{ background: '#E11D4814', border: '1px solid #E11D4844' }}
         >
           <I.Alert size={16} color="#E11D48" />
           <span className="text-sm font-semibold" style={{ color: '#E11D48' }}>
             🔴 {pendingColleges.length} college{pendingColleges.length > 1 ? 's' : ''} awaiting verification — tap to review
           </span>
         </button>
       )}
 
       {tab === 'overview' && (
         <div className="space-y-5">
           <div className="grid md:grid-cols-4 gap-3">
             <PastelStatTile tone="indigo" label="Total colleges" value={totalColleges} icon={<I.Building size={18} />} />
             <PastelStatTile tone="teal" label="Verified colleges" value={verifiedCount} icon={<I.ShieldCheck size={18} />} />
             <PastelStatTile tone="sky" label="Total applications" value={overview?.total_applications ?? 0} icon={<I.File size={18} />} />
             <PastelStatTile tone="orange" label="Revenue" value={fmtMoney(overview?.revenue ?? 0)} icon={<I.IndianRupee size={18} />} />
           </div>
 
           <Card className="p-4">
             <p className="text-sm font-bold mb-3">Application funnel</p>
             <div className="flex gap-2 overflow-x-auto">
               {FUNNEL_STAGES.map((s) => (
                 <div key={s} className="text-center shrink-0" style={{ minWidth: 90 }}>
                   <p className="text-lg font-bold" style={{ color: T.growth }}>{funnel?.[s] ?? 0}</p>
                   <p className="text-[10px]" style={{ color: C.faint }}>{STATUS_LABEL[s]}</p>
                 </div>
               ))}
             </div>
           </Card>
 
           <div className="grid md:grid-cols-2 gap-3">
             <Card className="p-4">
               <p className="text-sm font-bold mb-2">Data quality — colleges with missing sections</p>
               {(!overview?.data_quality || overview.data_quality.length === 0) ? (
                 <p className="text-xs" style={{ color: C.faint }}>All verified colleges have complete profiles.</p>
               ) : (
                 overview.data_quality.map((c) => (
                   <p key={c.id} className="text-xs py-1">
                     <b>{c.name}</b>: {c.missing.join(', ')}
                   </p>
                 ))
               )}
             </Card>
             <Card className="p-4">
               <p className="text-sm font-bold mb-2">Recent applications</p>
               {(recent?.applications || []).map((a) => (
                 <p key={a.id} className="text-xs py-1 flex items-center justify-between">
                   <span>{a.student} → {a.college}</span>
                   <StudentBadge variant={studentStatusVariant(a.status)}>{STATUS_LABEL[a.status]}</StudentBadge>
                 </p>
               ))}
             </Card>
           </div>
         </div>
       )}
 
       {tab === 'students' && (
         <div className="space-y-2">
           {(students?.students || []).map((u) => (
             <Card key={u.id} className="p-4 flex items-center justify-between flex-wrap gap-2">
               <div>
                 <p className="font-semibold text-sm">
                   {u.name} {u.suspended && <StudentBadge variant="danger">Suspended</StudentBadge>}
                 </p>
                 <p className="text-xs" style={{ color: C.body }}>
                   {u.email} · {u.applications_count} application(s)
                 </p>
               </div>
               <div className="flex gap-2">
                 <Btn variant="outline" tone="copper" className="!text-xs !py-1.5" onClick={() => setQuestionTarget({ type: 'student', email: u.email })}>
                   Raise question
                 </Btn>
                 <Btn variant="outline" tone={u.suspended ? 'jade' : 'danger'} className="!text-xs !py-1.5" onClick={() => setSuspendTarget({ type: 'student', email: u.email })}>
                   {u.suspended ? 'Restore' : 'Suspend'}
                 </Btn>
               </div>
             </Card>
           ))}
         </div>
       )}
 
       {tab === 'colleges' && (
         <div className="space-y-3">
           {(colleges?.colleges || []).map((c) => (
             <Card key={c.id} className="p-4 flex items-center justify-between flex-wrap gap-2">
               <div>
                 <p className="font-semibold text-sm">{c.name}</p>
                 <p className="text-xs" style={{ color: C.body }}>
                   {c.city}, {c.state} · {c.completion ?? 0}% complete
                 </p>
               </div>
               <div className="flex items-center gap-2 flex-wrap">
                 <StudentBadge variant={studentStatusVariant(c.partner_status)}>
                   {COLLEGE_STATUS_LABEL[c.partner_status]}
                 </StudentBadge>
                 <Btn variant="outline" tone="jade" className="!text-xs !py-1.5" onClick={() => { setDetailTarget(c.id); setShowBank(false); }}>
                   View details
                 </Btn>
                 {(c.partner_status === 'submitted' || c.partner_status === 'under_verification') && (
                   <Btn className="!text-xs !py-1.5" onClick={() => verifyCollege.mutate(c.id)}>Approve</Btn>
                 )}
                 {(c.partner_status === 'submitted' || c.partner_status === 'under_verification') && (
                   <Btn variant="outline" tone="copper" className="!text-xs !py-1.5" onClick={() => { setCorrectionTarget(c); setCorrectionNote(''); }}>
                     Request correction
                   </Btn>
                 )}
                 {c.partner_status === 'verified' && (
                   <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" onClick={() => setSuspendTarget({ type: 'college', id: c.id })}>
                     Suspend
                   </Btn>
                 )}
                 {c.partner_status === 'suspended' && (
                   <Btn className="!text-xs !py-1.5" onClick={() => suspendCollege.mutate({ id: c.id, reason: '' })}>Restore</Btn>
                 )}
               </div>
             </Card>
           ))}
         </div>
       )}
 
       {tab === 'applications' && (
         <div className="space-y-2">
           {(applications?.applications || []).map((a: AdminAppRow) => (
             <Card key={a.id} className="p-4 flex items-center justify-between flex-wrap gap-2">
               <div>
                 <p className="font-semibold text-sm">{a.student} → {a.college}</p>
                 <p className="text-xs" style={{ color: C.body }}>{a.course}</p>
               </div>
               <StudentBadge variant={studentStatusVariant(a.status)}>{STATUS_LABEL[a.status]}</StudentBadge>
             </Card>
           ))}
         </div>
       )}
 
       {tab === 'payments' && (
         <div className="space-y-5">
           <div className="space-y-2">
             {(payments?.payments || []).map((p: AdminPaymentRow) => (
               <Card key={p.id} className="p-3 flex items-center justify-between text-xs">
                 <span>{p.txn_id} · {p.college} · {p.method}</span>
                 <span className="font-semibold">{fmtMoney(p.amount)}</span>
               </Card>
             ))}
           </div>
           <div>
             <p className="text-sm font-bold mb-2">Refund Requests</p>
             {refundRows.length === 0 ? (
               <p className="text-sm" style={{ color: C.faint }}>No refund or cancellation requests yet.</p>
             ) : (
               <div className="space-y-2">
                 {refundRows.map((r) => (
                   <Card key={r.id} className="p-3">
                     <div className="flex items-center justify-between flex-wrap gap-2">
                       <div>
                         <p className="text-xs font-semibold">
                           {r.type === 'admission_fee' ? 'Admission cancellation' : 'Application fee refund'} — {r.college_name}
                         </p>
                         <p className="text-[11px]" style={{ color: C.body }}>
                           {r.app_number} · {r.student_email} · {fmtMoney(r.amount)}
                           {r.refund_percent ? ` (${r.refund_percent}%)` : ''} · {r.reason}
                         </p>
                       </div>
                       <StudentBadge variant={studentStatusVariant(r.status)}>{r.status}</StudentBadge>
                     </div>
                     {r.status === 'requested' && (
                       <div className="flex gap-2 mt-2">
                         <Btn className="!text-xs !py-1" onClick={() => setRefundStatus(r.id, 'approved')}>Approve</Btn>
                         <Btn variant="outline" tone="danger" className="!text-xs !py-1" onClick={() => setRefundStatus(r.id, 'rejected')}>Reject</Btn>
                       </div>
                     )}
                   </Card>
                 ))}
               </div>
             )}
           </div>
         </div>
       )}
 
       {tab === 'reviews' && <ReviewModerationPanel />}
       {tab === 'questions' && <TicketsPanel />}
       {tab === 'analytics' && (
         <div className="grid md:grid-cols-3 gap-3">
           <Card className="p-4">
             <p className="text-xs" style={{ color: C.body }}>Verification rate</p>
             <p className="text-xl font-bold mt-1">{verificationRate}%</p>
           </Card>
           <Card className="p-4">
             <p className="text-xs" style={{ color: C.body }}>Review reports</p>
             <p className="text-xl font-bold mt-1">{reportCount}</p>
           </Card>
           <Card className="p-4">
             <p className="text-xs" style={{ color: C.body }}>Open support tickets</p>
             <p className="text-xl font-bold mt-1">{openTickets}</p>
           </Card>
         </div>
       )}
 
       {tab === 'auditlogs' && (
         <div className="space-y-2">
           {(audit?.audit_log || []).map((a) => (
             <Card key={a.created_at + a.action + a.resource} className="p-3 flex items-center justify-between text-xs">
               <span><b>{a.action}</b> · {a.resource} · {a.user_email}</span>
               <span style={{ color: C.faint }}>{a.created_at}</span>
             </Card>
           ))}
         </div>
       )}
 
       {/* Suspend modal (reference L1478–1479) */}
       <Modal open={!!suspendTarget} onClose={() => setSuspendTarget(null)} title="Confirm action">
         {suspendTarget && (
           <div className="space-y-3">
             <div className="flex items-center gap-2 text-xs p-2 rounded-lg" style={{ background: '#E11D4814', color: '#E11D48' }}>
               <I.Alert size={14} /> This action is logged in the audit trail.
             </div>
             <p className="text-sm">This will change access for this {suspendTarget.type}. Provide a reason:</p>
             <TInput value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="Reason" />
             <Btn
               tone="danger"
               disabled={!suspendReason}
               onClick={() => {
                 if (suspendTarget.type === 'student' && suspendTarget.email) {
                   const s = students?.students.find((x) => x.email === suspendTarget.email);
                   suspendStudent.mutate({ id: s?.id || '', suspend: !s?.suspended, reason: suspendReason });
                 } else if (suspendTarget.id) {
                   suspendCollege.mutate({ id: suspendTarget.id, reason: suspendReason });
                 }
                 setSuspendTarget(null);
                 setSuspendReason('');
               }}
             >
               Confirm
             </Btn>
           </div>
         )}
       </Modal>
 
       {/* Raise-question modal (reference L1478–1479) */}
       <Modal open={!!questionTarget} onClose={() => setQuestionTarget(null)} title="Raise a question">
         {questionTarget && (
           <div className="space-y-3">
             <textarea
               value={questionText}
               onChange={(e) => setQuestionText(e.target.value)}
               placeholder="e.g. Please upload your latest NAAC certificate"
               className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
               style={{ minHeight: 80 }}
             />
             <Btn
               onClick={() => {
                 if (questionTarget.type === 'student') {
                   raiseQuestion.mutate({ to_user_email: questionTarget.email, message: questionText });
                 }
                 setQuestionTarget(null);
                 setQuestionText('');
               }}
               disabled={!questionText.trim()}
             >
               Send question
             </Btn>
           </div>
         )}
       </Modal>
 
       {/* Request-correction modal */}
       <Modal open={!!correctionTarget} onClose={() => setCorrectionTarget(null)} title="Request correction">
         {correctionTarget && (
           <div className="space-y-3">
             <p className="text-sm">Correction note for {correctionTarget.name}:</p>
             <textarea
               value={correctionNote}
               onChange={(e) => setCorrectionNote(e.target.value)}
               placeholder="e.g. Please update your NAAC certificate"
               className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
               style={{ minHeight: 80 }}
             />
             <Btn
               onClick={() => {
                 if (correctionNote.trim()) correctCollege.mutate({ id: correctionTarget.id, note: correctionNote });
                 setCorrectionTarget(null);
                 setCorrectionNote('');
               }}
               disabled={!correctionNote.trim()}
             >
               Send correction
             </Btn>
           </div>
         )}
       </Modal>
 
       {/* College detail modal (reference L1491–1497) */}
       {detailTarget && <CollegeDetailModal id={detailTarget} onClose={() => setDetailTarget(null)} />}
     </LuminaPageShell>
   );
 }
 
 function CollegeDetailModal({ id, onClose }: { id: string; onClose: () => void }) {
   const { data } = useAdminCollegeDetail(id);
   const [showBank, setShowBank] = useState(false);
   const c: AdminCollegeDetail['college'] | undefined = data?.college;
 
   return (
     <Modal open onClose={onClose} title={c?.name || ''} wide>
       {data && c && (
         <div className="space-y-4 text-sm">
           <div className="flex items-center gap-2 flex-wrap">
             <StudentBadge variant={studentStatusVariant(c.partner_status)}>
               {COLLEGE_STATUS_LABEL[c.partner_status]}
             </StudentBadge>
             <StudentBadge variant="success">{data.arv.level} · ARV {data.arv.score}/100</StudentBadge>
             <StudentBadge variant="info">{data.completion.percent}% profile complete</StudentBadge>
           </div>
           <div className="grid md:grid-cols-2 gap-3 text-xs">
             <p><b>Institution type: </b>{c.institution_type} · {c.ownership}</p>
             <p><b>Location: </b>{c.city}, {c.state}</p>
             <p><b>Representative: </b>{c.rep_name || 'Not provided'} ({c.rep_designation || '—'})</p>
             <p><b>Contact: </b>{c.official_email || 'Not provided'} · {c.official_phone || '—'}</p>
             <p><b>Legal: </b>NAAC {c.legal_naac || '—'} · AISHE {c.legal_aishe || '—'} · AICTE {c.legal_aicte || '—'}</p>
             <p><b>Courses: </b>{c.course_count} listed</p>
           </div>
           <div className="pt-3 border-t" style={{ borderColor: C.border }}>
             <div className="flex items-center justify-between">
               <p className="font-semibold text-xs">Bank details (confidential — Super Admin only)</p>
               <button onClick={() => setShowBank(!showBank)} className="text-xs underline font-medium" style={{ color: T.growth }}>
                 {showBank ? 'Hide' : 'Reveal'}
               </button>
             </div>
             {showBank ? (
               c.bank_account_number ? (
                 <p className="text-xs mt-1" style={{ color: C.body }}>
                   {c.bank_account_name} · {c.bank_account_number} · {c.bank_ifsc}
                 </p>
               ) : (
                 <p className="text-xs mt-1" style={{ color: C.faint }}>Not submitted yet.</p>
               )
             ) : (
               <p className="text-xs mt-1" style={{ color: C.faint }}>••••••••••• (hidden)</p>
             )}
           </div>
         </div>
       )}
     </Modal>
   );
 }
