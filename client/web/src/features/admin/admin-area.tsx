// features/admin/admin-area.tsx — the AARVETHU Super Admin console (reference
// AdminArea L1409–1497): overview, students, colleges, applications, payments,
// reviews, questions, partners, analytics, plus the trust/growth/
// schema/categories/course-catalog/incidents/staff/site-pages consoles,
// suspend / raise-question / college-detail modals.
  // Admin-role only (reference dispatch: role === "admin" → AdminArea).
  // Reviews/questions reuse shared panels — single source, no duplication (§6.3a).
 'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRoleGate } from '@/components/need-login';
import { useTabParam } from '@/lib/use-tab-param';
 import {
   useAdminOverview, useAdminFunnel, useAdminRecentApps, useAdminColleges,
   useAdminStudents, useAdminApplications, useAdminPayments, useAdminRefunds,
    useAdminCollegeDetail, useAdminReviews,
    useCorrectCollege, useSuspendCollege, useSuspendStudent,
   useRaiseQuestion, useDecideRefund, AdminAppRow, AdminPaymentRow, AdminRefundRow, AdminCollegeDetail,
 } from './hooks';
 import { TicketsPanel, ReviewModerationPanel } from '@/features/shared/shared-panels';
import { PartnersPanel } from './partners-panel';
import { PartnerRequestsPanel } from './partner-requests-panel';
import { TrustPanel } from './trust-panel';
import { PricingPanel } from './pricing-panel';
import { PartnerContractsPanel } from './partner-contracts-panel';
import { PartnerKycDecisionPanel, PartnerPublicationsPanel } from './wave3-partner-panels';
import { NilaKbPanel } from './wave4-nila-kb-panel';
import { AdminSlaConfigPanel, AdminSlaAppealsPanel } from './wave5-sla-panel';
import { AdminCareerModerationPanel } from './wave6-career-panel';
import { AdminLearningModerationPanel } from './wave7-learning-panel';
import { GuideRoutingPanel } from './guide-routing-panel';
import { GrowthPanel } from './growth-panel';
import { ProfileSchemaPanel } from './profile-schema-panel';
import { CategoriesPanel } from './categories-panel';
import { CourseCatalogPanel } from './course-catalog-panel';
 import { GuideVerificationsPanel } from './guide-verifications-panel';
 import { IncidentsPanel } from './incidents-panel';
 import { PaymentGatewayPanel } from './payment-gateway-panel';
 import { AuditLogPanel } from './audit-log-panel';
 import { SentQuestionsPanel } from './sent-questions-panel';
 import { UsersPanel } from './users-panel';
 import { LoginAttemptsPanel } from './login-attempts-panel';
 import { SitePagesPanel } from './site-pages/site-pages-panel';
 import { CollegeManagementPanel } from './college-management-panel';
import { SponsorCampaignsPanel } from '@/features/shared/sponsor-campaigns-panel';
import { FlowGuide } from '@/components/flow-guide';
import { ExternalQueuePanel, ExternalDisputeQueuePanel } from '@/features/support/batch3-queues';
import { NilaReviewPanel } from '@/features/support/seconddash-queues';
import { ModuleReleasesPanel } from './module-releases-panel';
 import { useSupportTickets } from '../support/hooks';
import { Card, Btn, Modal, TInput, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { ADMIN_HELP } from './help-content';
 import { StudentBadge, studentStatusVariant } from '@/components/ui/student-feedback';
import { StatusBadge } from '@/components/ui/status-badge';
  import { T, C } from '@/lib/tokens';
 import { STATUS_LABEL, COLLEGE_STATUS_LABEL, fmtMoney } from '@/lib/admissions-constants';
 import { LuminaPageShell } from '@/components/ui/student-page-shell';
 import { PastelStatTile } from '@/components/ui/student-stats';
import { MiniBarChart, type BarDatum } from '@/components/ui/data-viz';

const ANALYTICS_RANGES = ['7d', '30d', '90d', 'all'] as const;
type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

function buildTrend(apps: Array<{ created_at?: string }>, range: AnalyticsRange): BarDatum[] {
  const now = Date.now();
  const day = 86400000;
  const buckets: BarDatum[] = [];
  const countIn = (start: number, end: number) =>
    apps.filter((a) => {
      const t = a.created_at ? new Date(a.created_at).getTime() : NaN;
      return Number.isFinite(t) && t >= start && t < end;
    }).length;
  if (range === '7d' || range === '30d') {
    const n = range === '7d' ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) {
      const end = now - i * day;
      const start = end - day;
      const d = new Date(end);
      buckets.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, value: countIn(start, end) });
    }
  } else if (range === '90d') {
    for (let i = 12; i >= 0; i--) {
      const end = now - i * 7 * day;
      const start = end - 7 * day;
      const d = new Date(end);
      buckets.push({ label: `W${13 - i}`, value: countIn(start, end), hint: `Week ending ${d.toLocaleDateString()}` });
    }
  } else {
    const byMonth = new Map<string, number>();
    for (const a of apps) {
      if (!a.created_at) continue;
      const d = new Date(a.created_at);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      byMonth.set(key, (byMonth.get(key) ?? 0) + 1);
    }
    [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).forEach(([k, v]) => {
      buckets.push({ label: k, value: v });
    });
  }
  return buckets;
}
 
 // 'courses' is the Course Catalog console (migration 086) — the platform-owned
  // degree + branch + shortform vocabulary colleges pick from. It sits next to
  // 'categories' in the sidebar for the same reason: both are definition tables
  // the platform owns and a college may only choose from.
  const TABS = ['overview', 'students', 'colleges', 'catalog', 'applications', 'payments', 'trust', 'pricing', 'contracts', 'growth', 'sponsor-campaigns', 'schema', 'categories', 'courses', 'guideverification', 'guide-routing', 'reviews', 'questions', 'partners', 'partner-kyc', 'partner-publications', 'requests', 'analytics', 'incidents', 'audit-log', 'users', 'loginattempts', 'site-contact', 'site-terms', 'site-privacy', 'site-refund', 'site-fees', 'site-sla', 'site-guide-agreement', 'external-approvals', 'external-disputes', 'nila-unanswered', 'nila', 'sla', 'sla-appeals', 'career', 'learning', 'releases'] as const;
  // Legacy flat ?tab= ids → hub { tab, sub } destinations (College Hub and
  // Catalog & Schema). Kept in TABS so deep links resolve before redirect.
  const LEGACY_TAB_REDIRECT: Record<string, { tab: string; sub: string }> = {
    requests: { tab: 'colleges', sub: 'requests' },
    'guide-routing': { tab: 'colleges', sub: 'guide-routing' },
    categories: { tab: 'catalog', sub: 'categories' },
    courses: { tab: 'catalog', sub: 'courses' },
    schema: { tab: 'catalog', sub: 'schema' },
    'sponsor-campaigns': { tab: 'catalog', sub: 'sponsor-campaigns' },
  };
 const FUNNEL_STAGES = ['submitted', 'under_review', 'shortlisted', 'offer', 'confirmed'];
 
export function AdminArea() {
  const gate = useRoleGate('admin');
  const queryEnabled = gate.user?.role === 'admin';
  // ?tab= is the single source of truth — the role-shell sidebar (navMode
  // 'tab') pushes ?tab=<id>, and the in-page tab bar writes the same param.
  const { active: tab, setTab } = useTabParam(TABS, 'overview');
  const router = useRouter();
  const searchParams = useSearchParams();
  const sub = searchParams.get('sub') ?? '';
  useEffect(() => {
    const dest = LEGACY_TAB_REDIRECT[tab];
    if (dest) {
      router.replace(`?tab=${dest.tab}&sub=${dest.sub}`, { scroll: false });
    }
  }, [tab, router]);
 
   // Modals
   const [suspendTarget, setSuspendTarget] = useState<{ type: string; email?: string; id?: string } | null>(null);
   const [suspendReason, setSuspendReason] = useState('');
   const [questionTarget, setQuestionTarget] = useState<{ type: string; email: string } | null>(null);
   const [questionText, setQuestionText] = useState('');
   const [detailTarget, setDetailTarget] = useState<string | null>(null);
   const [showBank, setShowBank] = useState(false);
   const [correctionTarget, setCorrectionTarget] = useState<{ id: string; name: string } | null>(null);
   const [correctionNote, setCorrectionNote] = useState('');
   const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('30d');
 
   // Data
   const { data: overview } = useAdminOverview(queryEnabled);
   const { data: funnel } = useAdminFunnel(queryEnabled);
   const { data: recent } = useAdminRecentApps(queryEnabled);
   const { data: colleges } = useAdminColleges({ limit: 200 }, queryEnabled);
   const { data: students } = useAdminStudents(queryEnabled);
   const { data: applications } = useAdminApplications(queryEnabled);
   const { data: payments } = useAdminPayments(queryEnabled);
   const { data: refunds } = useAdminRefunds(queryEnabled);
   const { data: supportTickets } = useSupportTickets(queryEnabled);
   const { data: reviews } = useAdminReviews(queryEnabled);
 
   const correctCollege = useCorrectCollege();
   const suspendCollege = useSuspendCollege();
   const suspendStudent = useSuspendStudent();
   const raiseQuestion = useRaiseQuestion();
   const decideRefund = useDecideRefund();
 
   const collegeRows = colleges?.colleges ?? [];
   const pendingColleges = collegeRows.filter(
     (c) => c.partner_status === 'submitted' || c.partner_status === 'under_verification'
   );
   const openTickets = (supportTickets?.tickets || []).filter((t) => t.status === 'open').length;
   const reportCount = (reviews?.reviews || []).filter((r) => r.status === 'reported').length;
   const verifiedCount = overview?.verified_colleges ?? 0;
   const totalColleges = overview?.total_colleges ?? 0;
   const verificationRate = totalColleges ? Math.round((100 * verifiedCount) / totalColleges) : 0;
 
   // RefundRequestsPanel (reference L1383–1398)
   const refundRows: AdminRefundRow[] = refunds?.refund_requests || [];
   const setRefundStatus = (id: string, decision: string) => decideRefund.mutate({ id, decision });

   if (!gate.ready) return gate.gateNode;
 
   return (
      <LuminaPageShell>
       <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
         <div className="flex items-center gap-2">
           <h1 className="type-h1" style={{ color: T.trust }}>
             AARVETHU Super Admin
           </h1>
           <InfoButton entry={ADMIN_HELP['admin.page']} variant="modal" />
         </div>
         <p className="text-sm" style={{ color: C.body }}>
           Full platform oversight — {gate.user?.name}
         </p>
       </div>

       {/* Flow guide */}
        <FlowGuide scene="admin" className="mb-4" />
        {/* Pending-verification banner — rendered on every tab (user-directed
           2026-10-01) so the rail's pending-college count is not lost when the
           redundant in-page tab strip was removed. */}
       {pendingColleges.length > 0 && (
         <div className="mb-4 flex items-center gap-2">
           <button
             onClick={() => router.push('?tab=colleges&sub=directory', { scroll: false })}
             className="flex-1 text-left rounded-xl p-3 flex items-center gap-2"
             style={{ background: '#E11D4814', border: '1px solid #E11D4844' }}
           >
             <I.Alert size={16} color="#E11D48" />
             <span className="text-sm font-semibold" style={{ color: '#E11D48' }}>
               🔴 {pendingColleges.length} college{pendingColleges.length > 1 ? 's' : ''} awaiting verification — tap to review
             </span>
           </button>
           <InfoButton entry={ADMIN_HELP['admin.pending-banner']} />
         </div>
       )}
 
       {tab === 'overview' && (
         <div className="space-y-5">
            <div className="grid md:grid-cols-4 gap-3">
              <PastelStatTile tone="indigo" label="Total colleges" value={totalColleges} icon={<I.Building size={18} />} info={<InfoButton entry={ADMIN_HELP['overview.total-colleges']} />} />
              <PastelStatTile tone="teal" label="Verified colleges" value={verifiedCount} icon={<I.ShieldCheck size={18} />} info={<InfoButton entry={ADMIN_HELP['overview.verified']} />} />
              <PastelStatTile tone="sky" label="Total applications" value={overview?.total_applications ?? 0} icon={<I.File size={18} />} info={<InfoButton entry={ADMIN_HELP['overview.applications']} />} />
              <PastelStatTile tone="orange" label="Revenue" value={fmtMoney(overview?.revenue ?? 0)} icon={<I.IndianRupee size={18} />} info={<InfoButton entry={ADMIN_HELP['overview.revenue']} />} />
            </div>
 
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 items-stretch">
              {([
                ['Partner requests', 'colleges&sub=requests'],
                ['Guide routing', 'colleges&sub=guide-routing'],
                ['Guide verification', 'guideverification'],
                ['External approvals', 'external-approvals'],
                ['External disputes', 'external-disputes'],
                ['Grievances', 'grievances'],
                ['NILA unanswered', 'nila-unanswered'],
                ['Incidents', 'incidents'],
                ['Audit log', 'audit-log'],
              ] as const).map(([label, target]) => {
                const [tabKey, subKey] = target.split('&sub=');
                return (
                  <button
                    key={target}
                    type="button"
                    onClick={() => router.push(`?tab=${tabKey}${subKey ? `&sub=${subKey}` : ''}`, { scroll: false })}
                    className="min-h-[64px] rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-slate-300"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600">Queue</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{label}</p>
                  </button>
                );
              })}
            </div>

            <Card className="p-4">
              <div className="mb-3 flex items-center gap-1">
                <p className="text-sm font-bold">Application funnel</p>
                <InfoButton entry={ADMIN_HELP['admin.funnel']} />
              </div>
             <div className="flex gap-2 overflow-x-auto">
               {FUNNEL_STAGES.map((s) => (
                 <div key={s} className="text-center shrink-0" style={{ minWidth: 90 }}>
                   <p className="text-lg font-bold" style={{ color: T.growth }}>{funnel?.[s] ?? 0}</p>
                   <p className="text-[10px]" style={{ color: C.faint }}>{STATUS_LABEL[s]}</p>
                 </div>
               ))}
             </div>
           </Card>
 
           <div className="grid gap-3 lg:grid-cols-12">
              <Card className="p-4 lg:col-span-7">
                <div className="mb-2 flex items-center gap-1">
                  <p className="text-sm font-bold">Data quality — colleges with missing sections</p>
                  <InfoButton entry={ADMIN_HELP['admin.data-quality']} />
                </div>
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
              <Card className="p-4 lg:col-span-5">
                <div className="mb-2 flex items-center gap-1">
                  <p className="text-sm font-bold">Recent applications</p>
                  <InfoButton entry={ADMIN_HELP['admin.recent-apps']} />
                </div>
               {(recent?.applications || []).map((a) => (
                 <p key={a.id} className="text-xs py-1 flex items-center justify-between gap-2">
                   <span className="truncate">{a.student} → {a.college}</span>
                   <StatusBadge status={a.status} label={STATUS_LABEL[a.status]} />
                 </p>
               ))}
             </Card>
           </div>
         </div>
       )}
 
       {tab === 'students' && (
         <div className="space-y-2">
           <div className="mb-2 flex items-center gap-1">
             <p className="text-sm font-bold">Students</p>
             <InfoButton entry={ADMIN_HELP['admin.students']} />
           </div>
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
               <div className="flex items-center gap-2">
                 <Btn variant="outline" tone="trust" className="!text-xs !py-1.5" onClick={() => setQuestionTarget({ type: 'student', email: u.email })}>
                   Raise question
                 </Btn>
                 <InfoButton entry={ADMIN_HELP['students.raise-question']} />
                 <Btn variant="outline" tone={u.suspended ? 'jade' : 'danger'} className="!text-xs !py-1.5" onClick={() => setSuspendTarget({ type: 'student', email: u.email })}>
                   {u.suspended ? 'Restore' : 'Suspend'}
                 </Btn>
                 <InfoButton entry={ADMIN_HELP['students.suspend']} />
               </div>
             </Card>
           ))}
         </div>
       )}
 
       {tab === 'colleges' && (sub === '' || sub === 'directory') && (
         <div className="space-y-3">
           <div className="flex flex-wrap items-center gap-1">
             <p className="text-sm font-bold">Colleges</p>
             <InfoButton entry={ADMIN_HELP['admin.colleges']} />
             <span className="mx-1 text-xs" style={{ color: C.faint }}>·</span>
             <span className="text-xs font-medium" style={{ color: C.body }}>Partner status</span>
             <InfoButton entry={ADMIN_HELP['admin.colleges-status']} />
           </div>
           {/* Super-Admin owns the same create/edit lifecycle as Support
               (user-directed 2026-10-19): draft provisioning, one-time
               credentials, profile editor and the OTP login shortcut. The
               shared CollegesTable keeps one card language; the detail modal
               below keeps the bank reveal. */}
           <CollegeManagementPanel
             onViewDetails={(college) => { setDetailTarget(college.id); setShowBank(false); }}
           />
         </div>
       )}
 
        {tab === 'applications' && (
          <div className="space-y-2">
            <div className="mb-2 flex items-center gap-1">
              <p className="text-sm font-bold">Applications</p>
              <InfoButton entry={ADMIN_HELP['admin.applications']} />
            </div>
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
 
        {tab === 'external-approvals' && <ExternalQueuePanel mode="admin" />}
        {tab === 'external-disputes' && <ExternalDisputeQueuePanel />}
        {tab === 'nila-unanswered' && <NilaReviewPanel />}
        {tab === 'nila' && <NilaKbPanel />}
        {tab === 'sla' && <AdminSlaConfigPanel />}
        {tab === 'sla-appeals' && <AdminSlaAppealsPanel />}
        {tab === 'career' && <AdminCareerModerationPanel />}
        {tab === 'learning' && <AdminLearningModerationPanel />}
        {tab === 'releases' && <ModuleReleasesPanel />}

        {tab === 'payments' && (
          <div className="space-y-5">
            <PaymentGatewayPanel />
            <div className="flex items-center gap-1">
              <p className="text-sm font-bold">Payments</p>
              <InfoButton entry={ADMIN_HELP['admin.payments']} />
            </div>
            <div className="space-y-2">
              {(payments?.payments || []).map((p: AdminPaymentRow) => (
                <Card key={p.id} className="p-3 flex items-center justify-between text-xs">
                  <span>{p.txn_id} · {p.college} · {p.method}</span>
                  <span className="font-semibold">{fmtMoney(p.amount)}</span>
                </Card>
              ))}
            </div>
            <div>
              <div className="mb-2 flex items-center gap-1">
                <p className="text-sm font-bold">Refund Requests</p>
                <InfoButton entry={ADMIN_HELP['payments.refunds']} />
              </div>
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
                        <div className="flex items-center gap-2 mt-2">
                          <Btn className="!text-xs !py-1" onClick={() => setRefundStatus(r.id, 'approved')}>Approve</Btn>
                          <Btn variant="outline" tone="danger" className="!text-xs !py-1" onClick={() => setRefundStatus(r.id, 'rejected')}>Reject</Btn>
                          <InfoButton entry={ADMIN_HELP['payments.refund-action']} />
                        </div>
                      )}
                   </Card>
                 ))}
               </div>
             )}
           </div>
         </div>
       )}
 
       {tab === 'trust' && <TrustPanel />}
      {tab === 'pricing' && <PricingPanel />}
      {tab === 'contracts' && <PartnerContractsPanel />}
      {tab === 'partner-kyc' && <PartnerKycDecisionPanel />}
      {tab === 'partner-publications' && <PartnerPublicationsPanel />}
      {/* College Hub sub-tabs + legacy flat ids (redirected above) */}
      {tab === 'colleges' && sub === 'requests' && <PartnerRequestsPanel />}
      {tab === 'colleges' && sub === 'guide-routing' && <GuideRoutingPanel />}
      {tab === 'guide-routing' && <GuideRoutingPanel />}
      {tab === 'growth' && <GrowthPanel />}
      {/* Catalog & Schema sub-tabs + legacy flat ids (redirected above) */}
      {tab === 'catalog' && sub === 'categories' && <CategoriesPanel />}
      {tab === 'catalog' && sub === 'courses' && <CourseCatalogPanel enabled={queryEnabled} />}
      {tab === 'catalog' && sub === 'schema' && <ProfileSchemaPanel />}
      {tab === 'catalog' && sub === 'sponsor-campaigns' && <SponsorCampaignsPanel />}
       {tab === 'sponsor-campaigns' && <SponsorCampaignsPanel />}
      {tab === 'schema' && <ProfileSchemaPanel />}
      {tab === 'categories' && <CategoriesPanel />}
      {tab === 'courses' && <CourseCatalogPanel enabled={queryEnabled} />}
      {tab === 'guideverification' && (
        <GuideVerificationsPanel enabled={queryEnabled} />
      )}
      {tab === 'reviews' && <ReviewModerationPanel />}
       {tab === 'questions' && (<><TicketsPanel /><SentQuestionsPanel /></>)}
       {tab === 'partners' && <PartnersPanel />}
       {tab === 'requests' && <PartnerRequestsPanel />}
       {tab === 'incidents' && <IncidentsPanel />}
       {tab === 'audit-log' && <AuditLogPanel />}
       {tab === 'analytics' && (
         <div className="space-y-3">
           <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
             <div className="flex items-center gap-1">
               <p className="text-sm font-bold">Analytics</p>
               <InfoButton entry={ADMIN_HELP['admin.analytics']} />
             </div>
             <div className="flex flex-wrap gap-1.5" role="group" aria-label="Trend range">
               {ANALYTICS_RANGES.map((r) => (
                 <button
                   key={r}
                   type="button"
                   aria-pressed={analyticsRange === r}
                   onClick={() => setAnalyticsRange(r)}
                   className={`min-h-[40px] rounded-xl px-3 text-sm font-medium sm:min-h-[32px] ${analyticsRange === r ? 'bg-[#0F1B3D] text-white' : 'border border-slate-200 text-slate-700'}`}
                 >
                   {r === 'all' ? 'All' : r}
                 </button>
               ))}
             </div>
           </div>
           <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
             <Card className="p-4">
               <p className="text-xs" style={{ color: C.body }}>Verification rate</p>
               <p className="text-xl font-bold mt-1 tabular-nums">{verificationRate}%</p>
             </Card>
             <Card className="p-4">
               <p className="text-xs" style={{ color: C.body }}>Review reports</p>
               <p className="text-xl font-bold mt-1 tabular-nums">{reportCount}</p>
             </Card>
             <Card className="p-4">
               <p className="text-xs" style={{ color: C.body }}>Open support tickets</p>
               <p className="text-xl font-bold mt-1 tabular-nums">{openTickets}</p>
             </Card>
           </div>
           <Card className="p-4">
             <p className="mb-3 text-sm font-bold">Applications trend ({analyticsRange === 'all' ? 'All' : analyticsRange})</p>
             <MiniBarChart
               data={buildTrend(recent?.applications ?? [], analyticsRange)}
               ariaLabel={`Applications trend for ${analyticsRange}`}
             />
           </Card>
         </div>
       )}
 
       {tab === 'users' && <UsersPanel />}
        {tab === 'loginattempts' && <LoginAttemptsPanel />}

        {/* Site Pages (migrations 083/084) — one independent panel/canvas per
            tab, ids matched 1:1 by ADMIN_SHELL nav. */}
        {tab === 'site-contact' && <SitePagesPanel docKey="contact" />}
        {tab === 'site-terms' && <SitePagesPanel docKey="terms" />}
        {tab === 'site-privacy' && <SitePagesPanel docKey="privacy" />}
        {tab === 'site-refund' && <SitePagesPanel docKey="refund_policy" />}
        {tab === 'site-fees' && <SitePagesPanel docKey="fee_schedule" />}
        {tab === 'site-sla' && <SitePagesPanel docKey="service_levels" />}
        {tab === 'site-guide-agreement' && <SitePagesPanel docKey="guide_partner_agreement" />}
 
       {/* Suspend modal (reference L1478–1479) */}
       <Modal open={!!suspendTarget} onClose={() => setSuspendTarget(null)} title="Confirm action">
         {suspendTarget && (
           <div className="space-y-3">
             <div className="flex items-center gap-2">
               <span className="text-xs font-medium" style={{ color: C.body }}>What this affects</span>
               <InfoButton entry={ADMIN_HELP['admin.suspend-modal']} />
             </div>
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
   const router = useRouter();
   const pathname = usePathname();
   const searchParams = useSearchParams();
   const c: AdminCollegeDetail['college'] | undefined = data?.college;
 
   // The modal stays a read-only summary; every input lives in the scoped
   // editor one click away (user-directed 2026-10-20). This bridge opens the
   // college's full profile without a second, diverging form.
   function openFullProfile() {
     const params = new URLSearchParams(searchParams.toString());
     params.set('tab', 'colleges');
     params.set('college', id);
     params.delete('create');
     onClose();
     router.push(`${pathname}?${params.toString()}`, { scroll: false });
   }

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
           <div className="flex justify-end border-t pt-3" style={{ borderColor: C.border }}>
             <Btn tone="trust" onClick={openFullProfile}>Edit full profile →</Btn>
           </div>
         </div>
       )}
     </Modal>
   );
 }
