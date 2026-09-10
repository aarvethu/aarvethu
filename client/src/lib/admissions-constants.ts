 // lib/admissions-constants.ts — shared status/format constants ported verbatim
 // from reference lines 108–119, 338–347 (STATUS_FLOW, STATUS_LABEL, STATUS_COLOR,
 // fmtMoney, genCode, maskMobile, SLA_HOURS, slaStatus, slaCancelWindow).
 import { T, C } from '@/lib/tokens';
 
 export const STATUS_FLOW = [
   'submitted',
   'under_review',
   'document_verification',
   'correction_required',
   'shortlisted',
   'offer',
   'fee_pending',
   'confirmed',
 ];
 
 export const STATUS_LABEL: Record<string, string> = {
   submitted: 'Submitted',
   under_review: 'Under Review',
   document_verification: 'Document Verification',
   correction_required: 'Correction Required',
   shortlisted: 'Shortlisted',
   offer: 'Offer Issued',
   fee_pending: 'Fee Pending',
   confirmed: 'Admission Confirmed',
   rejected: 'Rejected',
   withdrawn: 'Withdrawn',
   offer_unavailable: 'Admission Not Available — Another Admission Secured',
 };
 
 export const STATUS_COLOR: Record<string, string> = {
   submitted: '#8a8578',
   under_review: T.copper,
   document_verification: T.copper,
   correction_required: '#c0553f',
   shortlisted: T.jade,
   offer: T.jade,
   fee_pending: T.copper,
   confirmed: '#2f8f5b',
   rejected: '#c0553f',
   withdrawn: '#8a8578',
   offer_unavailable: '#8a8578',
 };
 
 export const SLA_HOURS = 24;
 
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

(End of file - total 99 lines)