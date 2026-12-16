// features/college/hooks.ts — TanStack Query hooks for the college portal
// (GET /college/portal + write endpoints). College role only. Moved out of
// features/catalog (the portal is college-role code, not public catalog code).
// Also re-exports the college-side application hooks from
// features/admissions so college code imports from its own folder.
'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { CollegeDetail, CourseDetail } from '@/hooks/use-college-detail';
import { useCollegeEditScope } from './edit-scope';

export {
  useCollegeApplications,
  useChangeApplicationStatus,
} from '@/features/admissions/hooks';

export interface CollegeCompletion {
  percent: number;
  missing_sections: string[];
}

export interface ARVResult {
  score: number;
  breakdown: Record<string, number>;
  level: ARVLevel;
  next_level?: ARVLevel;
}

export interface ARVLevel {
  name: string;
  min: number;
  benefits: string[];
}

export interface PortalAnalytics {
  profile_views_30d: number;
  shortlists: number;
  conversion_rate: number;
  total_applications: number;
  confirmed_applications: number;
}

export interface PortalMotivation {
  views_30d: number;
  applications_total: number;
  platform_weekly_apps: number;
}

export interface ScoreEvent {
  id: string;
  event_type: string;
  weight: number;
  description: string;
  related_type?: string;
  related_id?: string;
  created_at: string;
  expires_at: string;
}

export interface ScoreHealth {
  score: number;
  base: number;
  zone: string;
  penalties: ScoreEvent[];
  bonuses: ScoreEvent[];
}

export interface ScoringFlagRule {
  points: number;
  warn_hours?: number;
  deduct_hours?: number;
  repeat_days?: number;
  weekly_cap?: number;
  sla_hours?: number;
  warn_threshold?: number;
  suspend_threshold?: number;
  expiry_days?: number;
}

export interface ScoringRules {
  penalties: Record<string, ScoringFlagRule>;
  bonuses: Record<string, unknown>;
  payout?: { days: number };
  support?: { email: string; phone: string };
}

export interface SeatUpdateHealth {
  due: boolean;
  deducted: boolean;
  courses: number;
  hours_overdue: number;
  warn_hours: number;
  deduct_hours: number;
}

export interface PortalEarnings {
  holdings: number;
  locked_amount?: number;
  eligible_amount?: number;
  next_payout_amount: number;
  next_payout_date: string;
}

// Growth tier matrix (user-directed 2026-09-27). The tile ladder is gated on
// CONFIRMED ADMISSIONS; each metric row keeps its own per-column check.
export interface GrowthTier {
  level: number;
  key: string;
  name: string;
  min: number;
  range: string;
  credits: number;
  price_inr: number;
  benefits: string[];
  unlocked: boolean;
  source?: 'earned' | 'paid';
}

export interface GrowthMetricCell {
  range: string;
  achieved: boolean;
  hint?: string;
}

export interface GrowthMetric {
  key: string;
  label: string;
  hint: string;
  display: string;
  raw: number;
  gate?: boolean;
  cells: GrowthMetricCell[];
  achieved: number;
}

export interface GrowthNext {
  level: number;
  name: string;
  admissions_needed: number;
  price_inr: number;
  benefits?: string[];
}

export interface GrowthSummary {
  tiers: GrowthTier[];
  metrics: GrowthMetric[];
  current_tier: number;
  admissions_total: number;
  leads_total: number;
  credits_earned: number;
  next?: GrowthNext;
}

export interface GrowthUnlockResult {
  level: number;
  name: string;
  credits_granted: number;
  balance: number;
  txn_id: string;
  message: string;
}

// CollegeCategoryRef is the portal's category membership (migration 074).
export interface CollegeCategoryRef {
  id: string;
  slug: string;
  name: string;
  icon: string;
}

export interface PortalResponse {
  college: CollegeDetail;
  categories?: CollegeCategoryRef[];
  completion: CollegeCompletion;
  arv: ARVResult;
  analytics: PortalAnalytics;
  score_health?: ScoreHealth;
  scoring_rules?: ScoringRules;
  seat_update_health?: SeatUpdateHealth;
  earnings?: PortalEarnings;
  growth?: GrowthSummary;
}

function useCollegeEditTarget() {
  const collegeId = useCollegeEditScope();
  return {
    collegeId,
    base: collegeId ? `/admin/colleges/${collegeId}` : '/college',
    queryKey: collegeId ? ['admin-college-profile', collegeId] : ['college-portal'],
  } as const;
}

// invalidateCollegeTarget refreshes the scoped editor payload and, when an
// Admin/Support operator is editing another college, the card list and detail
// modal too — so completion %, missing-section chips and View details never
// show a stale profile after a save (user-directed 2026-10-20).
function invalidateCollegeTarget(qc: ReturnType<typeof useQueryClient>, target: ReturnType<typeof useCollegeEditTarget>) {
  qc.invalidateQueries({ queryKey: target.queryKey });
  if (target.collegeId) {
    qc.invalidateQueries({ queryKey: ['admin-colleges'] });
    qc.invalidateQueries({ queryKey: ['admin-college-detail', target.collegeId] });
  }
}

// normalizePortal is the shaped read for GET /college/portal (AGENTS §3.5).
// A client newer than its API can receive a payload where optional collections
// are absent (e.g. the pre-337fc78 growth shape carried levels[], not tiers[]).
// Filling the documented empty values here keeps every consumer on the happy
// path and degrades skew to the shared EmptyState instead of a white screen.
function normalizePortal(raw: PortalResponse): PortalResponse {
  return {
    ...raw,
    categories: raw.categories ?? [],
    completion: {
      ...raw.completion,
      missing_sections: raw.completion?.missing_sections ?? [],
    },
    growth: raw.growth
      ? { ...raw.growth, tiers: raw.growth.tiers ?? [], metrics: raw.growth.metrics ?? [] }
      : raw.growth,
  };
}

export function useCollegePortal(enabled = true) {
  const target = useCollegeEditTarget();
  return useQuery<PortalResponse>({
    queryKey: target.queryKey,
    queryFn: () => api(target.base === '/college' ? `/college/portal` : `${target.base}/profile`),
    enabled,
    select: normalizePortal,
  });
}

// GET /college/portal/motivation — honest loss-aversion banner aggregates
// (Phase F): own views vs own applications + platform-wide weekly count.
export function usePortalMotivation() {
  return useQuery<PortalMotivation>({
    queryKey: ['college-portal-motivation'],
    queryFn: () => api(`/college/portal/motivation`),
  });
}

export function useUpdateSection() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ section, data }: { section: string; data: Record<string, unknown> }) =>
      api<{ message: string }>(`${target.base}/${section}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      api<{ message: string }>(`${target.base}/profile`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

export function useUpdateScholarships() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (scholarships: string) =>
      api<{ message: string }>(`${target.base}/scholarships`, {
        method: 'PATCH',
        body: JSON.stringify({ scholarships }),
      }),
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

// useUpdateCollegeCategories replaces the college's category membership via
// PUT /college/categories (migration 074). One mutation path (§3.5).
export function useUpdateCollegeCategories() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (categoryIds: string[]) =>
      api<{ message: string }>(`${target.base}/categories`, {
        method: 'PUT',
        body: JSON.stringify({ category_ids: categoryIds }),
      }),
    onSuccess: () => {
      invalidateCollegeTarget(qc, target);
      qc.invalidateQueries({ queryKey: ['college-categories'] });
    },
  });
}

// useUploadCollegeImage uploads the college's building photo (multipart → R2,
// §6.1k). api() auto-detects FormData and attaches the CSRF token. Returns the
// presigned image_url for immediate display; invalidates the portal so the hero
// and media panel refresh together.
export function useUploadCollegeImage() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ file }: { file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return api<{ image_url: string; message: string }>(`${target.base}/media/image`, { method: 'POST', body: fd });
    },
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

export function useUploadCollegeLogo() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ file }: { file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return api<{ logo_url: string; message: string }>(`${target.base}/media/logo`, { method: 'POST', body: fd });
    },
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

export function useUploadCollegePhoto() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ file }: { file: File }) => {
      const fd = new FormData();
      fd.append('file', file);
      return api<{ photo: { id: string; url: string; position: number }; message: string }>(`${target.base}/media/photos`, { method: 'POST', body: fd });
    },
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

export function useDeleteCollegePhoto() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (photoId: string) => api<{ message: string }>(`${target.base}/media/photos/${photoId}`, { method: 'DELETE' }),
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

export function useReorderCollegePhotos() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: (photoIds: string[]) => api<{ message: string }>(`${target.base}/media/photos/order`, { method: 'PATCH', body: JSON.stringify({ photo_ids: photoIds }) }),
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

export function useSubmitVerification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ status: string; message: string }>(`/college/submit-verification`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
  });
}

export function useCourseActions() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return {
    add: useMutation({
      mutationFn: (data: Record<string, unknown>) =>
        api<{ course: CourseDetail; message: string }>(`${target.base}/courses`, { method: 'POST', body: JSON.stringify(data) }),
      onSuccess: () => invalidateCollegeTarget(qc, target),
    }),
    update: useMutation({
      mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
        api<{ message: string }>(`${target.base}/courses/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
      onSuccess: () => invalidateCollegeTarget(qc, target),
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<{ outcome: string; message: string }>(`${target.base}/courses/${id}`, { method: 'DELETE' }),
      onSuccess: () => invalidateCollegeTarget(qc, target),
    }),
    restore: useMutation({
      mutationFn: (id: string) => api<{ message: string }>(`${target.base}/courses/${id}/restore`, { method: 'POST' }),
      onSuccess: () => invalidateCollegeTarget(qc, target),
    }),
    seats: useMutation({
      mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
        api<{ message: string }>(`${target.base}/courses/${id}/seats`, { method: 'PATCH', body: JSON.stringify(data) }),
      onSuccess: () => invalidateCollegeTarget(qc, target),
    }),
  };
}

export function useReviewReply() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, response }: { id: string; response: string }) =>
      api<{ message: string }>(`/college/reviews/${id}/reply`, { method: 'POST', body: JSON.stringify({ response }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['college-portal'] }),
  });
}

export function useSaveFoodMenu() {
  const qc = useQueryClient();
  const target = useCollegeEditTarget();
  return useMutation({
    mutationFn: ({ day, data }: { day: string; data: Record<string, unknown> }) =>
      api<{ message: string }>(`${target.base}/food-menu/${day}`, { method: 'PUT', body: JSON.stringify(data) }),
    onSuccess: () => invalidateCollegeTarget(qc, target),
  });
}

// Sponsored placement (user-directed 2026-09-25). A click row carries NO student
// identity — the college only ever sees the aggregate ledger.
export interface SponsorClick {
  created_at: string;
  source: string;
  sponsored: boolean;
  credits_spent: number;
}

// One advertisement product from the AY 2027–28 click price card
// (server SponsorSummary.placements, read from pricing_master.ad_click_prices).
export interface SponsorPlacement {
  placement: string;
  label: string;
  click_price: number;
  legacy: boolean;
}

export interface SponsorSummary {
  sponsored: boolean;
  balance: number;
  credits_remaining: number;
  credits_spent_total: number;
  organic_clicks_30d: number;
  sponsored_clicks_30d: number;
  min_credit_purchase?: number;
  max_credit_purchase?: number;
  placements?: SponsorPlacement[];
  clicks: SponsorClick[];
}

// GET /college/sponsor — real aggregates over the click ledger + wallet.
export function useSponsorSummary(enabled = true) {
  return useQuery<SponsorSummary>({
    queryKey: ['college-sponsor'],
    queryFn: () => api(`/college/sponsor`),
    enabled,
  });
}

// POST /college/sponsor/topup — mock gateway top-up; invalidates the sponsor
// console and the portal (so the top-bar CollegeScoreBadge/analytics refresh).
export function useSponsorTopUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (credits: number) =>
      api<{ balance: number; txn_id: string; sponsored: boolean; invoice_number?: string; message: string }>(`/college/sponsor/topup`, {
        method: 'POST',
        body: JSON.stringify({ credits }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['college-sponsor'] });
      qc.invalidateQueries({ queryKey: ['college-portal'] });
      qc.invalidateQueries({ queryKey: ['college-billing'] });
    },
  });
}

// ─── Sponsor campaigns (V16, migration 117) ──────────────────────────────────
// Per-click budget campaigns: reserve a budget, moderation, scheduled/live,
// clicks consume the reserved budget, unused remainder released at the end.
export type SponsorCampaignStatus =
  | 'pending_moderation'
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'rejected'
  | 'completed'
  | 'cancelled';

export interface SponsorCampaign {
  id: string;
  college_id?: string;
  college_name?: string;
  name: string;
  placement: string;
  target_state: string;
  target_course: string;
  budget_credits: number;
  spent_credits: number;
  remaining_credits: number;
  click_price: number;
  start_date: string;
  end_date: string;
  status: SponsorCampaignStatus;
  moderation_note?: string;
  created_at: string;
  clicks: number;
}

export interface CreateSponsorCampaignInput {
  name: string;
  placement: string;
  target_state: string;
  target_course: string;
  budget_credits: number;
  start_date: string;
  end_date: string;
}

export interface SponsorCampaignActionResult {
  status: SponsorCampaignStatus;
  released: number;
}

// GET /college/sponsor/campaigns — the college's campaigns.
export function useSponsorCampaigns(enabled = true) {
  return useQuery<{ campaigns: SponsorCampaign[] }>({
    queryKey: ['college-sponsor-campaigns'],
    queryFn: () => api(`/college/sponsor/campaigns`),
    enabled,
  });
}

// POST /college/sponsor/campaigns — create + reserve budget + send to moderation.
export function useCreateSponsorCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSponsorCampaignInput) =>
      api<{ campaign: SponsorCampaign; message: string }>(`/college/sponsor/campaigns`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['college-sponsor-campaigns'] });
      qc.invalidateQueries({ queryKey: ['college-sponsor'] });
      qc.invalidateQueries({ queryKey: ['college-portal'] });
      qc.invalidateQueries({ queryKey: ['college-billing'] });
    },
  });
}

// POST /college/sponsor/campaigns/{id}/{pause|resume|cancel}.
export function useSponsorCampaignAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'pause' | 'resume' | 'cancel' }) =>
      api<SponsorCampaignActionResult>(`/college/sponsor/campaigns/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['college-sponsor-campaigns'] });
      qc.invalidateQueries({ queryKey: ['college-sponsor'] });
      qc.invalidateQueries({ queryKey: ['college-portal'] });
      qc.invalidateQueries({ queryKey: ['college-billing'] });
    },
  });
}

// POST /college/growth/unlock — pay the internal mock gateway to skip to the
// next growth tier. Invalidates the portal, sponsor and billing views together.
export function useUnlockGrowthLevel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<GrowthUnlockResult>(`/college/growth/unlock`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['college-portal'] });
      qc.invalidateQueries({ queryKey: ['college-sponsor'] });
      qc.invalidateQueries({ queryKey: ['college-billing'] });
    },
  });
}

// ─── Billing & Credits (user-directed 2026-09-26) ────────────────────────────
// Every figure is a real aggregate over the college wallet ledger, invoices,
// application-fee earnings and payout cycles. Credits are a sandbox ledger and
// the internal mock gateway collects no money.
export interface BillingLedgerEntry {
  created_at: string;
  kind: string;
  description: string;
  reference?: string;
  credits: number;
  balance_after: number;
  invoice_number?: string;
}

export interface BillingInvoice {
  id: string;
  invoice_number: string;
  credits: number;
  inr_per_credit: number;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  status: string;
  gateway: string;
  txn_id: string;
  created_at: string;
}

export interface BillingEarnings {
  holdings: number;
  locked_amount?: number;
  eligible_amount?: number;
  collected_total: number;
  platform_fee_total: number;
  next_payout_amount: number;
  next_payout_date: string;
}

export interface BillingEarningRow {
  created_at: string;
  application_number?: string;
  college_amount: number;
  platform_amount: number;
  txn_id: string;
  fee_type?: string;
  eligible_at?: string;
}

export interface BillingPayout {
  cycle_start: string;
  cycle_end: string;
  amount: number;
  status: string;
  settled_by?: string;
  settled_at?: string;
}

export interface BillingSummary {
  college_name?: string;
  balance: number;
  credits_purchased_total: number;
  credits_spent_total: number;
  spent_by_kind: Record<string, number>;
  ledger: BillingLedgerEntry[];
  invoices: BillingInvoice[];
  earnings: BillingEarnings;
  earnings_rows: BillingEarningRow[];
  payouts: BillingPayout[];
}

// normalizeBilling is the shaped read for GET /college/billing (AGENTS §3.5).
// The whole tab renders from one payload, so defaulting every collection here
// removes the downstream `.length`/`.holdings` crashes in one place when the
// API predates a field.
function normalizeBilling(raw: Partial<BillingSummary>): BillingSummary {
  return {
    college_name: raw.college_name,
    balance: raw.balance ?? 0,
    credits_purchased_total: raw.credits_purchased_total ?? 0,
    credits_spent_total: raw.credits_spent_total ?? 0,
    spent_by_kind: raw.spent_by_kind ?? {},
    ledger: raw.ledger ?? [],
    invoices: raw.invoices ?? [],
    earnings: {
      holdings: raw.earnings?.holdings ?? 0,
      collected_total: raw.earnings?.collected_total ?? 0,
      platform_fee_total: raw.earnings?.platform_fee_total ?? 0,
      next_payout_amount: raw.earnings?.next_payout_amount ?? 0,
      next_payout_date: raw.earnings?.next_payout_date || '—',
    },
    earnings_rows: raw.earnings_rows ?? [],
    payouts: raw.payouts ?? [],
  };
}

// GET /college/billing — one request for the whole billing page.
export function useBillingSummary(enabled = true) {
  return useQuery<Partial<BillingSummary>, Error, BillingSummary>({
    queryKey: ['college-billing'],
    queryFn: () => api(`/college/billing`),
    enabled,
    select: normalizeBilling,
  });
}

// ─── Monthly consolidated billing report (AY 2027–28) ────────────────────────
// One calendar month over the separate credits ledger and settlement ledger:
// the college's share, the AARVETHU charge deducted from it, and the payout
// cycles that closed.
export interface BillingMonthly {
  month: string;
  college_name?: string;
  credits_purchased: number;
  credits_spent: number;
  spent_by_kind: Record<string, number>;
  purchased_amount: number;
  college_earned: number;
  platform_charges: number;
  application_fees: number;
  admission_fees: number;
  application_charge: number;
  admission_charge: number;
  payouts_settled: number;
  payouts_pending: number;
  ledger: BillingLedgerEntry[];
  invoices: BillingInvoice[];
}

function normalizeBillingMonthly(raw: Partial<BillingMonthly>): BillingMonthly {
  return {
    month: raw.month ?? '',
    college_name: raw.college_name,
    credits_purchased: raw.credits_purchased ?? 0,
    credits_spent: raw.credits_spent ?? 0,
    spent_by_kind: raw.spent_by_kind ?? {},
    purchased_amount: raw.purchased_amount ?? 0,
    college_earned: raw.college_earned ?? 0,
    platform_charges: raw.platform_charges ?? 0,
    application_fees: raw.application_fees ?? 0,
    admission_fees: raw.admission_fees ?? 0,
    application_charge: raw.application_charge ?? 0,
    admission_charge: raw.admission_charge ?? 0,
    payouts_settled: raw.payouts_settled ?? 0,
    payouts_pending: raw.payouts_pending ?? 0,
    ledger: raw.ledger ?? [],
    invoices: raw.invoices ?? [],
  };
}

// GET /college/billing/monthly?month=YYYY-MM — the monthly consolidated report.
export function useBillingMonthly(month: string, enabled = true) {
  return useQuery<Partial<BillingMonthly>, Error, BillingMonthly>({
    queryKey: ['college-billing-monthly', month],
    queryFn: () => api(`/college/billing/monthly?month=${encodeURIComponent(month)}`),
    enabled,
    select: normalizeBillingMonthly,
  });
}

