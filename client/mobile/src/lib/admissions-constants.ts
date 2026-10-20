// admissions-constants.ts — shared status/format constants ported verbatim from
// client/web/src/lib/admissions-constants.ts (STATUS_FLOW, STATUS_LABEL,
// STATUS_GROUP, APP_TABS, STAGES, stageState, fmtMoney, fmtDateShort, daysUntil,
// maskMobile, genCode, SLA_HOURS, slaStatus, validPct, fee caps).
// Pure module: no React, no platform imports, so it can be unit-tested with the
// same jest setup as lib/email.ts.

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
  offer_unavailable: 'Admission Not Available — Another Admission Secured',
};

export const SLA_HOURS = 24;

// College fee caps (mirror the server 062 CHECKs); the platform adds a flat
// ₹250 on top of the college application fee.
export const MAX_COLLEGE_APPLICATION_FEE = 750;
export const MAX_COLLEGE_ADMISSION_FEE = 10000;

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
  return v !== '' && !Number.isNaN(n) && n >= 0 && n <= 100;
}

// Tab bucketing (honest — statuses are never misfiled; counts always real).
export const STATUS_GROUP: Record<string, string> = {
  submitted: 'progress',
  under_review: 'progress',
  correction_required: 'progress',
  shortlisted: 'progress',
  offer: 'offers',
  fee_pending: 'offers',
  confirmed: 'offers',
  withdrawn: 'withdrawn',
  rejected: 'all',
  offer_unavailable: 'all',
};

// App tabs: id → label (count suffix added live from the real filtered list).
export const APP_TABS: readonly { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'progress', label: 'In Progress' },
  { id: 'offers', label: 'Offers' },
  { id: 'withdrawn', label: 'Withdrawn' },
];

// Bug-for-bug parity with web applications.tsx's groupOf: unknown statuses land
// in the 'all' bucket rather than crashing.
export function groupOf(status: string): string {return STATUS_GROUP[status] || 'all';}

// 5 display stages mapped from the 8 real statuses.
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
// stage is `current`. The `correction_required` variant (amber ring) is exposed
// so the card can render it — it still lives under the review stage.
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

// Ownership label → the exact DB value the search filter compares against
// (mirror of the server's normalizeOwnership and web search-filters.tsx).
export function ownershipDbValue(label: string | undefined | null): string | undefined {
  if (!label) return undefined;
  if (label === 'Deemed University') return 'Deemed';
  if (label === 'Autonomous') return 'Autonomous College';
  return label;
}