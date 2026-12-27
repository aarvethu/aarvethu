 // lib/admissions-constants.ts — shared status/format constants ported verbatim
 // from reference lines 108–119, 338–347 (STATUS_FLOW, STATUS_LABEL, STATUS_COLOR,
 // fmtMoney, genCode, maskMobile, SLA_HOURS, slaStatus, slaCancelWindow).
 import { T, C } from '@/lib/tokens';
 
 export const STATUS_FLOW = [
   'submitted',
   'under_review',
   'correction_required',
   'shortlisted',
   'offer',
   'fee_pending',
   'confirmed',
 ];
 
 export const STATUS_LABEL: Record<string, string> = {
   submitted: 'Submitted',
   under_review: 'Under Review',
   correction_required: 'Correction Required',
   shortlisted: 'Shortlisted',
   offer: 'Offer Issued',
   fee_pending: 'Fee Pending',
   confirmed: 'Admission Confirmed',
   rejected: 'Rejected',
   withdrawn: 'Withdrawn',
   resubmitted: 'Resubmitted',
   accepted: 'Seat Accepted',
   paid: 'Payment Received',
   refund_pending: 'Refund Pending',
   refunded: 'Refunded',
   expired: 'Expired',
   offer_unavailable: 'Admission Not Available — Another Admission Secured',
 };
 
 export const STATUS_COLOR: Record<string, string> = {
   submitted: '#8a8578',
   under_review: T.copper,
   correction_required: '#c0553f',
   shortlisted: T.jade,
   offer: T.jade,
   fee_pending: T.copper,
   confirmed: '#2f8f5b',
   rejected: '#c0553f',
   withdrawn: '#8a8578',
   resubmitted: T.copper,
   accepted: T.jade,
   paid: '#2f8f5b',
   refund_pending: T.copper,
   refunded: '#8a8578',
   expired: '#8a8578',
   offer_unavailable: '#8a8578',
 };
 
 export const SLA_HOURS = 24;

 // College fee caps. Mirror the server's maxCollegeApplicationFee /
 // maxCollegeAdmissionFee (college_portal_service.go) and the 062 CHECK
 // constraints. AY 2027–28 deduction model: the student pays the college's
// listed fee only; AARVETHU deducts its ₹250 application service charge and
// ₹750 confirmed admission charge from that fee, never on top of it.
 export const MAX_COLLEGE_APPLICATION_FEE = 750;
 export const MAX_COLLEGE_ADMISSION_FEE = 10000;
 
 // College partner status maps (reference aarvethu-app-v8.html COLLEGE_STATUS_COLOR
 // / COLLEGE_STATUS_LABEL). Rendered by the college portal overview.
 export const COLLEGE_STATUS_LABEL: Record<string, string> = {
   draft: 'Draft',
   submitted: 'Submitted',
   under_verification: 'Under Verification',
   correction_required: 'Correction Required',
   verified: 'Verified',
   suspended: 'Suspended',
   rejected: 'Rejected',
 };
 
 export const COLLEGE_STATUS_COLOR: Record<string, string> = {
   draft: '#8a8578',
   submitted: T.copper,
   under_verification: T.copper,
   correction_required: '#c0553f',
   verified: T.jade,
   suspended: '#c0553f',
   rejected: '#c0553f',
 };
 
 export function todayStr(): string {
   return new Date().toISOString().slice(0, 10);
 }
 
 export function fmtMoney(n: number | null | undefined): string {
   return n || n === 0 ? '₹' + Number(n).toLocaleString('en-IN') : '—';
 }
 
 export function maskMobile(m?: string): string {
   if (!m) return 'Private';
   return '*'.repeat(Math.max(0, m.length - 2)) + m.slice(-2);
 }
 
 export function genCode(prefix: string): string {
   const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
   let s = '';
   for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
   return `ARV-${prefix}-${s}`;
 }
 
 export function slaStatus(status: string, createdAt: string): { overdue: boolean; hoursElapsed: number } | null {
   if (status !== 'submitted') return null;
   const created = new Date(createdAt);
   const hoursElapsed = (Date.now() - created.getTime()) / 3600000;
   return { overdue: hoursElapsed > SLA_HOURS, hoursElapsed: Math.max(0, Math.round(hoursElapsed)) };
 }
 
  export function validPct(v: string): boolean {
    const n = Number(v);
    return v !== '' && !isNaN(n) && n >= 0 && n <= 100;
  }

  // ─── Student applications tracker (doc §6.1i) ──────────────────────────────
  // Pure display derivations for the "Track your progress" card. No data is
  // invented: every label/date/count traces to a real status, timeline entry,
  // deadline or timeline details (AGENTS.md §3.4 / §3.6).

  // Status pill for the redesigned card — richer labels than STATUS_LABEL so the
  // card reads like the image ("In Progress", "Offer Received", "Admission
  // Confirmed") while the value stays the real app.status.
  export const CARD_STATUS_PILL: Record<string, { label: string; color: string }> = {
    submitted: { label: 'Submitted', color: C.muted },
    under_review: { label: 'In Progress', color: '#D97706' },
    correction_required: { label: 'Correction Required', color: C.danger },
    shortlisted: { label: 'Shortlisted', color: T.growth },
    offer: { label: 'Offer Received', color: T.growth },
    fee_pending: { label: 'Fee Pending', color: '#D97706' },
    confirmed: { label: 'Admission Confirmed', color: T.growth },
    rejected: { label: 'Rejected', color: C.danger },
    withdrawn: { label: 'Withdrawn', color: C.muted },
    offer_unavailable: { label: 'Admission Not Available', color: C.muted },
  };

  // Tab bucketing (honest — statuses are never misfiled; counts always real).
  export const STATUS_GROUP: Record<string, string> = {
    submitted: 'progress',
    under_review: 'progress',
    correction_required: 'progress',
    resubmitted: 'progress',
    shortlisted: 'progress',
    offer: 'offers',
    accepted: 'offers',
    fee_pending: 'offers',
    paid: 'offers',
    confirmed: 'offers',
    withdrawn: 'withdrawn',
    refund_pending: 'withdrawn',
    refunded: 'withdrawn',
    rejected: 'all',
    offer_unavailable: 'all',
    expired: 'all',
  };

  // App tabs: id → label (count suffix added live from the real filtered list).
  export const APP_TABS: readonly { id: string; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'progress', label: 'In Progress' },
    { id: 'offers', label: 'Offers' },
    { id: 'withdrawn', label: 'Withdrawn' },
  ];

  // 5 display stages mapped from the 8 real statuses (doc §6.1i). `matches`
  // is the set of real statuses whose timeline entry marks that stage done.
  export const STAGES: { key: string; label: string; matches: string[] }[] = [
    { key: 'submitted', label: 'Application Submitted', matches: ['submitted'] },
    {
      key: 'review',
      label: 'Under Review',
      matches: ['under_review', 'correction_required'],
    },
    { key: 'shortlisted', label: 'Interview / Counselling', matches: ['shortlisted'] },
    { key: 'offer', label: 'Offer Received', matches: ['offer', 'fee_pending'] },
    { key: 'confirmed', label: 'Admission Confirmation', matches: ['confirmed'] },
  ];

  export interface StageState {
    key: string;
    label: string;
    done: boolean;
    current: boolean;
    date?: string;
  }

  // Compute per-stage state from the real timeline. The stage is `done` once a
  // real timeline entry for any of its statuses exists; the earliest non-done
  // stage is `current`. The `correction_required` variant (amber ring) is
  // exposed so the card can render it — it still lives under the review stage.
  export function stageState(status: string, timelineDates: Record<string, string>): {
    stages: StageState[];
    correction: boolean;
  } {
    const terminal = ['withdrawn', 'rejected', 'offer_unavailable'].includes(status);
    const stages: StageState[] = STAGES.map((s, i) => {
      const done = s.matches.some((m) => m in timelineDates);
      const next = STAGES[i + 1];
      const current = !terminal && !done && !(next && next.matches.some((m) => m in timelineDates));
      const date = s.matches
        .map((m) => timelineDates[m])
        .filter(Boolean)
        .sort()[0];
      return { key: s.key, label: s.label, done, current, date };
    });
    // Amber-ring variant when the real status is correction_required.
    const correction = status === 'correction_required';
    return { stages, correction };
  }

  export function fmtDateShort(iso?: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // Whole days from today until the given date (negative = past). null when the
  // date string is unparseable.
  export function daysUntil(dateStr?: string): number | null {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    return Math.ceil((d.getTime() - Date.now()) / 86400000);
  }
