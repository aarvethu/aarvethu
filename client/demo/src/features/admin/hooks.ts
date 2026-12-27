 // features/admin/hooks.ts — TanStack Query hooks for the admin/support domain.
 // All admin endpoints require the admin/support role (server-enforced).
 'use client';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { api, ApiError, RateLimitError } from '@/lib/api-client';
import { shouldRetryTaxonomyRead } from '@/lib/query-retry';
 import type { CompanyProfile } from '@/hooks/use-legal-doc';
 
 export type { CompanyProfile };
 
export interface DataQualityCollege {
  id: string;
  name: string;
  missing: string[];
}

export interface AdminOverview {
  total_colleges: number;
  verified_colleges: number;
  total_applications: number;
  revenue: number;
  data_quality?: DataQualityCollege[];
}

export interface CollegeRow {
  id: string;
  name: string;
  city: string;
  state: string;
  partner_status: string;
  correction_note?: string;
  rating: number;
  score: number;
  completion: number;
  listing_type?: 'verified_partner' | 'information_listing';
  source_provenance?: string;
  is_published?: boolean;
  completion_percent?: number;
}

export interface AdminCollegesParams {
  q?: string;
  listing_type?: 'verified_partner' | 'information_listing';
  partner_status?: string;
  published?: boolean;
  limit?: number;
  offset?: number;
}

export interface AdminCollegesResponse {
  colleges: CollegeRow[];
  total: number;
}
 
 export interface StudentRow {
   id: string;
   email: string;
   name: string;
   suspended: boolean;
   suspend_reason?: string;
   applications_count: number;
 }
 
 export interface ReviewRow {
   id: string;
   college_id: string;
   college: string;
   student_email: string;
   text: string;
   status: string;
   college_response?: string;
 }
 
 export function useAdminOverview(enabled = true) {
   return useQuery<AdminOverview>({
     queryKey: ['admin-overview'],
     queryFn: () => api(`/admin/overview`),
     enabled,
   });
 }
 
 export function useAdminFunnel(enabled = true) {
   return useQuery<Record<string, number>>({
     queryKey: ['admin-funnel'],
     queryFn: () => api(`/admin/funnel`),
     enabled,
   });
 }
 
 export function useAdminRecentApps(enabled = true) {
   return useQuery<{ applications: Array<{ id: string; app_number: string; status: string; created_at: string; student: string; college: string; course: string }> }>({
     queryKey: ['admin-recent'],
     queryFn: () => api(`/admin/applications/recent`),
     enabled,
   });
 }
 
export function adminCollegesQuery(params: AdminCollegesParams = {}): string {
   const qs = new URLSearchParams();
   if (params.q) qs.set('q', params.q);
   if (params.listing_type) qs.set('listing_type', params.listing_type);
   if (params.partner_status) qs.set('partner_status', params.partner_status);
   if (params.published !== undefined) qs.set('published', String(params.published));
   if (params.limit !== undefined) qs.set('limit', String(params.limit));
   if (params.offset !== undefined && params.offset > 0) qs.set('offset', String(params.offset));
   const s = qs.toString();
   return s ? `/admin/colleges?${s}` : `/admin/colleges`;
 }

export function useAdminColleges(params: AdminCollegesParams = {}, enabled = true) {
   return useQuery<AdminCollegesResponse>({
     queryKey: ['admin-colleges', params],
     queryFn: () => api(adminCollegesQuery(params)),
     enabled,
   });
 }
 
 export function useAdminStudents(enabled = true) {
   return useQuery<{ students: StudentRow[] }>({
     queryKey: ['admin-students'],
     queryFn: () => api(`/admin/students`),
     enabled,
   });
 }
 
 export function useAdminReviews(enabled = true) {
   return useQuery<{ reviews: ReviewRow[] }>({
     queryKey: ['admin-reviews'],
     queryFn: () => api(`/admin/reviews`),
     enabled,
   });
 }

  
  // ─── Admin mutations ─────────────────────────────────────────────────────────
 
 export function usePublishCollege() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, published }: { id: string; published: boolean }) =>
      api<{ message: string }>(`/admin/colleges/${id}/publish`, {
        method: 'POST',
        body: JSON.stringify({ published }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-colleges'] }),
  });
}

export function useVerifyCollege() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: (id: string) => api<{ message: string }>(`/admin/colleges/${id}/verify`, { method: 'POST' }),
     onSuccess: () => {
       qc.invalidateQueries({ queryKey: ['admin-colleges'] });
       qc.invalidateQueries({ queryKey: ['admin-overview'] });
     },
   });
 }
 
 export function useCorrectCollege() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, note }: { id: string; note: string }) =>
       api<{ message: string }>(`/admin/colleges/${id}/correct`, { method: 'POST', body: JSON.stringify({ note }) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-colleges'] }),
   });
 }
 
 export function useSuspendCollege() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, reason }: { id: string; reason: string }) =>
       api<{ message: string }>(`/admin/colleges/${id}/suspend`, { method: 'POST', body: JSON.stringify({ reason }) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-colleges'] }),
   });
 }
 
 export function useSuspendStudent() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, suspend, reason }: { id: string; suspend: boolean; reason?: string }) =>
       api<{ message: string }>(`/admin/students/${id}/suspend`, {
         method: 'POST',
         body: JSON.stringify({ suspend, reason: reason || '' }),
       }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-students'] }),
   });
 }
 
 export function useModerateReview() {
   const qc = useQueryClient();
   return useMutation({
     mutationFn: ({ id, status }: { id: string; status: string }) =>
       api<{ message: string }>(`/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
     onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-reviews'] }),
   });
 }
 
export function useDecideRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: string; note?: string }) =>
      api<{ message: string }>(`/admin/refunds/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, note: note || '' }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['refunds'] }),
  });
}

export interface CollegeCredentials {
  college_id: string;
  email: string;
  password: string;
}

export interface CreateCollegeInput {
  name: string;
  short_name?: string;
  established_year?: number | string;
  website?: string;
  category_ids: string[];
  ownership: string;
  state: string;
  district?: string;
  city: string;
  locality?: string;
  pin?: string;
  address?: string;
  official_email: string;
  official_phone?: string;
  alt_phone?: string;
  rep_name: string;
  rep_designation?: string;
  rep_email?: string;
  rep_mobile?: string;
  listing_type?: 'verified_partner' | 'information_listing';
  source_provenance?: string;
  last_checked_at?: string;
  publish?: boolean;
}

export function useCreateCollegeAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCollegeInput) => api<CollegeCredentials>('/admin/colleges', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-colleges'] }),
  });
}

export function useResetCollegePassword() {
  return useMutation({
    mutationFn: (id: string) => api<CollegeCredentials>(`/admin/colleges/${id}/reset-password`, { method: 'POST' }),
  });
}

export function useDeleteCollege() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api<{ message: string }>(`/admin/colleges/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-colleges'] }),
  });
}

// ─── Admin console (reference AdminArea L1471–1497) ─────────────────────────

export interface AdminAppRow {
  id: string;
  student: string;
  college: string;
  course: string;
  status: string;
}

export interface AdminPaymentRow {
  id: string;
  txn_id: string;
  college: string;
  method: string;
  amount: number;
  status?: string;
}

export interface AdminRefundRow {
  id: string;
  application_id?: string;
  app_number?: string;
  student_email?: string;
  college_name?: string;
  type: string;
  refund_percent?: number;
  reason: string;
  amount: number;
  status: string;
  decision_note?: string;
  decided_by?: string;
  decided_at?: string;
  created_at?: string;
}

export interface AdminCollegeDetail {
  college: {
    id?: string;
    name?: string;
    partner_status: string;
    institution_type?: string;
    ownership?: string;
    city?: string;
    state?: string;
    official_email?: string;
    official_phone?: string;
    course_count?: number;
    rep_name?: string;
    rep_designation?: string;
    legal_naac?: string;
    legal_aishe?: string;
    legal_aicte?: string;
    bank_account_name?: string;
    bank_account_number?: string;
    bank_ifsc?: string;
  };
  arv: { score: number; level: string };
  completion: { percent: number };
}

export function useAdminApplications(enabled = true) {
  return useQuery<{ applications: AdminAppRow[] }>({
    queryKey: ['admin-applications'],
    queryFn: () => api(`/admin/applications`),
    enabled,
  });
}

export function useAdminPayments(enabled = true) {
  return useQuery<{ payments: AdminPaymentRow[] }>({
    queryKey: ['admin-payments'],
    queryFn: () => api(`/admin/payments`),
    enabled,
  });
}

// GET /admin/refunds — the admissions admin refund panel (query key matches
// useDecideRefund's invalidation).
export function useAdminRefunds(enabled = true) {
  return useQuery<{ refund_requests: AdminRefundRow[] }>({
    queryKey: ['refunds'],
    queryFn: () => api(`/admin/refunds`),
    enabled,
  });
}

export function useAdminCollegeDetail(id: string, enabled = true) {
  return useQuery<AdminCollegeDetail>({
    queryKey: ['admin-college-detail', id],
    queryFn: () => api(`/admin/colleges/${id}`),
    enabled: enabled && id.length > 0,
  });
}

// POST /admin/questions {to_user_email, message} — reference L1436–1445.
export function useRaiseQuestion() {
  return useMutation({
    mutationFn: ({ to_user_email, message }: { to_user_email: string; message: string }) =>
      api<{ message: string }>(`/admin/questions`, {
        method: 'POST',
        body: JSON.stringify({ to_user_email, message }),
      }),
  });
}

// ─── Landing partners (system.landing_partners, §6.1y) ──────────────────────

export interface AdminPartner {
  id: string;
  kind: 'learning' | 'career';
  title: string;
  website_url: string;
  object_key?: string;
  image_path?: string;
  image_url: string;
  width?: number;
  height?: number;
  position: number;
  uploaded: boolean;
  updated_at: string;
}

// Invalidate both the admin list and the public landing rails after a mutation.
function invalidatePartners(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['admin-partners'] });
  qc.invalidateQueries({ queryKey: ['landing-partners'] });
}

export function useAdminPartners(enabled = true) {
  return useQuery<{ partners: AdminPartner[] }>({
    queryKey: ['admin-partners'],
    queryFn: () => api(`/admin/partners`),
    enabled,
    // A deterministic 4xx (validation, auth, bad route) must not be retried as
    // transient; api() already retries transient network/timeout reads. Without
    // this, one 400 became four identical console requests and buried the reason.
    retry: false,
  });
}

export function useCreatePartner() {
  const qc = useQueryClient();
  return useMutation({
    // A validation 4xx is deterministic — never retry it (the toast shows the
    // server's named reason instead).
    retry: false,
    mutationFn: (data: { kind: 'learning' | 'career'; title: string; website_url: string }) =>
      api<{ partner: AdminPartner; message: string }>('/admin/partners', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => invalidatePartners(qc),
  });
}

export function useUpdatePartner() {
  const qc = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: ({ id, title, website_url }: { id: string; title: string; website_url: string }) =>
      api<{ partner: AdminPartner; message: string }>(`/admin/partners/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title, website_url }),
      }),
    onSuccess: () => invalidatePartners(qc),
  });
}

export function useDeletePartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/admin/partners/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidatePartners(qc),
  });
}

export function useReorderPartners() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) =>
      api<{ message: string }>('/admin/partners/order', {
        method: 'PATCH',
        body: JSON.stringify({ ids }),
      }),
    onSuccess: () => invalidatePartners(qc),
  });
}

// ─── Partner requests (system.partner_requests, migration 080) ──────────────

export type PartnerRequestKind = 'guide' | 'college' | 'learning' | 'career';
export type PartnerRequestStatus = 'pending' | 'contacted' | 'approved' | 'rejected' | 'correction_requested';

export interface AdminPartnerRequest {
  id: string;
  kind: PartnerRequestKind;
  name: string;
  email: string;
  phone?: string;
  org?: string;
  website?: string;
  message?: string;
  status: PartnerRequestStatus;
  created_at: string;
  updated_at: string;
}

export function useAdminPartnerRequests(
  filters: { kind?: string; status?: string } = {},
  enabled = true,
) {
  const params = new URLSearchParams();
  if (filters.kind) params.set('kind', filters.kind);
  if (filters.status) params.set('status', filters.status);
  const qs = params.toString();
  return useQuery<{ requests: AdminPartnerRequest[]; count: number }>({
    queryKey: ['admin-partner-requests', filters.kind ?? '', filters.status ?? ''],
    queryFn: () => api(`/admin/partner-requests${qs ? `?${qs}` : ''}`),
    enabled,
  });
}

export function useDecidePartnerRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PartnerRequestStatus }) =>
      api<{ request: AdminPartnerRequest; message: string }>(`/admin/partner-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-partner-requests'] }),
  });
}

export function useRequestPartnerCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      api<{ request: AdminPartnerRequest; message: string }>(
        `/admin/partner-requests/${id}/request-correction`,
        { method: 'POST', body: JSON.stringify({ note }) },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-partner-requests'] }),
  });
}

export function useResendPartnerInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ invite: { email: string; delivery_attempts: number; expires_at: string }; message: string }>(
        `/admin/partner-requests/${id}/resend-invite`,
        { method: 'POST', body: JSON.stringify({}) },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-partner-requests'] }),
  });
}

// ─── College categories (system.college_categories, migration 074) ──────────

export interface AdminCategory {
  id: string;
  slug: string;
  name: string;
  icon: string;
  color?: string;
  active: boolean;
  sort_order: number;
  college_count: number;
}

export interface CategoryInput {
  slug: string;
  name: string;
  icon: string;
  color?: string;
  active: boolean;
  sort_order: number;
}

// Invalidate the admin list, the public taxonomy (landing/search) and the
// admin college list after any write.
function invalidateCategories(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['admin-college-categories'] });
  qc.invalidateQueries({ queryKey: ['college-categories'] });
}

export function useAdminCategories(enabled = true) {
  return useQuery<{ categories: AdminCategory[]; icons: string[] }>({
    queryKey: ['admin-college-categories'],
    queryFn: () => api('/admin/college-categories'),
    enabled,
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CategoryInput) =>
      api<AdminCategory>('/admin/college-categories', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => invalidateCategories(qc),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: CategoryInput & { id: string }) =>
      api<{ categories: AdminCategory[]; icons: string[] }>(`/admin/college-categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => invalidateCategories(qc),
  });
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/admin/college-categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateCategories(qc),
  });
}

// ─── Course Catalog (catalog.course_definitions, migration 086) ───────────
//
// The platform-owned vocabulary colleges pick from. It is a separate cache key
// from the public `course-definitions` query on purpose: this list includes
// RETIRED rows (so the console can show and re-activate them), while the public
// one is active-only. Editing here must therefore refresh both, or a college
// picker could keep offering something just deactivated.

export interface AdminCourseDefinition {
  id: string;
  degree: string;
  branch: string;
  shortform: string;
  level: string;
  duration: string;
  active: boolean;
  sort_order: number;
  offering_count: number;
}

export interface CourseDefinitionInput {
  degree: string;
  branch: string;
  shortform: string;
  level: string;
  duration: string;
  active: boolean;
  sort_order: number;
}

function invalidateCourseDefinitions(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['admin-course-definitions'] });
  // The college picker, apply wizard, student preference cascade and the search
  // degree/branch filters all read this one query.
  qc.invalidateQueries({ queryKey: ['course-definitions'] });
  // A new/retired course changes which colleges match each search facet.
  qc.invalidateQueries({ queryKey: ['search-facets'] });
}

// A taxonomy read is the one admin call whose most likely 5xx cause is
// DETERMINISTIC — the binary is ahead of the database and the list SELECTs
// catalog.course_definitions (migration 086). The global policy retries a 5xx
// three times, so a drifted deploy produced four identical 500s per mount, and a
// remount doubled it, which buried the one line that matters. The policy itself
// (and the 429 exception) lives in lib/query-retry.ts so it can be unit-tested;
// this adapter only maps the error object onto it.
function retryCourseDefinitions(failureCount: number, error: unknown): boolean {
  if (error instanceof RateLimitError) {
    return shouldRetryTaxonomyRead(failureCount, 429, error.retryAfterMs);
  }
  if (error instanceof ApiError) {
    return shouldRetryTaxonomyRead(failureCount, error.status);
  }
  // status 0 — a transport error (timeout/network), which has no HTTP status.
  return shouldRetryTaxonomyRead(failureCount, 0);
}

export function useAdminCourseDefinitions(enabled = true) {
  return useQuery<{
    definitions: AdminCourseDefinition[];
    levels: Record<string, string>;
    level_order: string[];
  }>({
    queryKey: ['admin-course-definitions'],
    queryFn: () =>
      api('/admin/course-definitions') as Promise<{
        definitions: AdminCourseDefinition[];
        levels: Record<string, string>;
        level_order: string[];
      }>,
    enabled,
    retry: retryCourseDefinitions,
  });
}

export function useCreateCourseDefinition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CourseDefinitionInput) =>
      api<AdminCourseDefinition>('/admin/course-definitions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => invalidateCourseDefinitions(qc),
  });
}

export function useUpdateCourseDefinition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: CourseDefinitionInput & { id: string }) =>
      api<AdminCourseDefinition>(`/admin/course-definitions/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => invalidateCourseDefinitions(qc),
  });
}

export function useDeleteCourseDefinition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/admin/course-definitions/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateCourseDefinitions(qc),
  });
}

// ─── Landing hero image (system.landing_assets, §6.1b) ──────────────────────

export interface AdminLandingHero {
  object_key?: string;
  image_url: string;
  width?: number;
  height?: number;
  uploaded: boolean;
  updated_at?: string;
}

// Invalidate both the admin hero and the public landing hero after a mutation.
function invalidateLandingHero(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['admin-landing-hero'] });
  qc.invalidateQueries({ queryKey: ['landing-hero'] });
}

export function useAdminLandingHero(enabled = true) {
  return useQuery<{ hero: AdminLandingHero }>({
    queryKey: ['admin-landing-hero'],
    queryFn: () => api(`/landing/hero`),
    enabled,
    // Deterministic 4xx must fail fast so the panel surfaces the server reason.
    retry: false,
  });
}

export function useDeleteLandingHero() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<{ message: string }>('/admin/landing/hero/image', { method: 'DELETE' }),
    onSuccess: () => invalidateLandingHero(qc),
  });
}

// ─── Trust rules & college payouts (Super-Admin Trust console) ────────────────

export interface TrustRulesResponse {
  rules: Record<string, unknown>;
  updated_by?: string;
  updated_at?: string;
}

export interface PayoutRow {
  id: string;
  college_id: string;
  college_name: string;
  cycle_start: string;
  cycle_end: string;
  amount: number;
  status: string;
  settled_by?: string;
  settled_at?: string;
  created_at: string;
  payment_kind?: string;
  available_at?: string;
  approved_by?: string;
  approved_at?: string;
}

export function useTrustRules() {
  return useQuery<TrustRulesResponse>({
    queryKey: ['admin-trust-rules'],
    queryFn: () => api('/admin/trust-rules'),
  });
}

export function useUpdateTrustRules() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rules: Record<string, unknown>) =>
      api<TrustRulesResponse>('/admin/trust-rules', { method: 'PUT', body: JSON.stringify({ rules }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-trust-rules'] }),
  });
}

export function usePayouts() {
  return useQuery<{ payouts: PayoutRow[]; count: number }>({
    queryKey: ['admin-payouts'],
    queryFn: () => api('/admin/payouts'),
  });
}

export function useApprovePayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/admin/payouts/${id}/approve`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-payouts'] }),
  });
}

export function useSettlePayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/admin/payouts/${id}/settle`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-payouts'] }),
  });
}

// ─── Growth engine + Profile Form Builder (migration 064, 2026-09-28) ─────────

export interface GrowthLevel {
  id: string;
  level: number;
  key: string;
  name: string;
  min_threshold: number;
  credits: number;
  price_inr: number;
  benefits: string[];
  active: boolean;
  sort_order: number;
}

export interface GrowthBand {
  level: number;
  min: number;
  label: string;
}

export interface GrowthMetric {
  id: string;
  key: string;
  label: string;
  hint: string;
  source_key: string;
  gate: boolean;
  unit: string;
  out_of?: number;
  bands: GrowthBand[];
  active: boolean;
  sort_order: number;
}

export interface GrowthSource {
  key: string;
  name: string;
}

export interface SchemaField {
  id: string;
  section_key: string;
  key: string;
  label: string;
  input_type: string;
  required: boolean;
  completion: boolean;
  has_min: boolean;
  min_value?: number;
  has_max: boolean;
  max_value?: number;
  max_length?: number;
  placeholder: string;
  help_text: string;
  options?: string[];
  source: 'column' | 'custom';
  source_table?: string;
  source_column?: string;
  active: boolean;
  sort_order: number;
}

export interface SchemaSection {
  id: string;
  key: string;
  title: string;
  subtitle: string;
  icon: string;
  kind: 'fields' | 'custom';
  completion_kind: 'all_required' | 'any_required' | 'custom' | 'none';
  include_in_completion: boolean;
  active: boolean;
  sort_order: number;
}

export interface ProfileSchema {
  sections: SchemaSection[];
  fields: SchemaField[];
}

export function useGrowthLevels() {
  return useQuery<{ levels: GrowthLevel[] }>({
    queryKey: ['admin-growth-levels'],
    queryFn: () => api('/admin/growth-levels'),
  });
}

export function useSaveGrowthLevels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (levels: GrowthLevel[]) =>
      api<{ levels: GrowthLevel[] }>('/admin/growth-levels', {
        method: 'PUT',
        body: JSON.stringify({ levels }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-growth-levels'] }),
  });
}

export function useGrowthMetrics() {
  return useQuery<{ metrics: GrowthMetric[]; sources: GrowthSource[] }>({
    queryKey: ['admin-growth-metrics'],
    queryFn: () => api('/admin/growth-metrics'),
  });
}

export function useSaveGrowthMetrics() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (metrics: GrowthMetric[]) =>
      api<{ metrics: GrowthMetric[] }>('/admin/growth-metrics', {
        method: 'PUT',
        body: JSON.stringify({ metrics }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-growth-metrics'] }),
  });
}

export function useProfileSchema() {
  return useQuery<ProfileSchema>({
    queryKey: ['admin-profile-schema'],
    queryFn: () => api('/admin/profile-schema'),
  });
}

export function useCreateSchemaSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: Partial<SchemaSection>) =>
      api<SchemaSection>('/admin/profile-schema/sections', { method: 'POST', body: JSON.stringify(s) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-profile-schema'] }),
  });
}

export function useUpdateSchemaSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: SchemaSection) =>
      api<ProfileSchema>(`/admin/profile-schema/sections/${s.id}`, { method: 'PATCH', body: JSON.stringify(s) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-profile-schema'] }),
  });
}

export function useDeleteSchemaSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/admin/profile-schema/sections/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-profile-schema'] }),
  });
}

export function useCreateSchemaField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (f: Partial<SchemaField>) =>
      api<SchemaField>('/admin/profile-schema/fields', { method: 'POST', body: JSON.stringify(f) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-profile-schema'] }),
  });
}

export function useUpdateSchemaField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (f: SchemaField) =>
      api<ProfileSchema>(`/admin/profile-schema/fields/${f.id}`, { method: 'PATCH', body: JSON.stringify(f) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-profile-schema'] }),
  });
}

export function useDeleteSchemaField() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<{ message: string }>(`/admin/profile-schema/fields/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-profile-schema'] }),
  });
}

// ─── Incident console (server-architecture.md §5.18) ─────────────────────────

export interface IncidentRow {
  id: string;
  incident_code: string;
  logged_at: string;
  last_seen_at: string;
  occurrence_count: number;
  correlation_id?: string;
  fingerprint: string;
  severity: 'debug' | 'info' | 'warn' | 'error' | 'critical';
  source: 'server' | 'client';
  service: string;
  environment: string;
  release?: string;
  http_method?: string;
  http_path?: string;
  http_status?: number;
  duration_ms?: number;
  user_id?: string;
  user_role?: string;
  college_id?: string;
  client_ip_masked?: string;
  user_agent?: string;
  error_type?: string;
  error_message?: string;
  stack_trace?: string;
  context?: Record<string, unknown>;
  status: 'unresolved' | 'resolved' | 'ignored';
  resolved_at?: string;
  resolved_by?: string;
}

export interface IncidentMetrics {
  total: number;
  unresolved: number;
  last_24h: number;
  critical_last_24h: number;
  by_severity: Record<string, number>;
}

export interface IncidentBucket {
  hour: string;
  total: number;
  critical: number;
}

export interface IncidentFilter {
  severity?: string;
  source?: string;
  service?: string;
  status?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

function incidentQuery(f: IncidentFilter): string {
  const p = new URLSearchParams();
  if (f.severity) p.set('severity', f.severity);
  if (f.source) p.set('source', f.source);
  if (f.service) p.set('service', f.service);
  if (f.status) p.set('status', f.status);
  if (f.q) p.set('q', f.q);
  if (f.limit) p.set('limit', String(f.limit));
  if (f.offset) p.set('offset', String(f.offset));
  const s = p.toString();
  return s ? `?${s}` : '';
}

export function useAdminIncidents(filter: IncidentFilter, enabled = true) {
  return useQuery<{ incidents: IncidentRow[]; total: number }>({
    queryKey: ['admin-incidents', filter],
    queryFn: () => api(`/admin/incidents${incidentQuery(filter)}`),
    enabled,
  });
}

export function useAdminIncidentMetrics(hours = 24, enabled = true) {
  return useQuery<{ metrics: IncidentMetrics; timeseries: IncidentBucket[] }>({
    queryKey: ['admin-incident-metrics', hours],
    queryFn: () => api(`/admin/incidents/metrics?hours=${hours}`),
    enabled,
  });
}

export function useAdminIncident(id: string, enabled = true) {
  return useQuery<IncidentRow>({
    queryKey: ['admin-incident', id],
    queryFn: () => api(`/admin/incidents/${id}`),
    enabled: enabled && id.length > 0,
  });
}

export function useUpdateIncidentStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api<IncidentRow>(`/admin/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-incidents'] });
      qc.invalidateQueries({ queryKey: ['admin-incident-metrics'] });
    },
  });
}

// ── Staff user management + login attempts (user-directed 2026-10-11) ──────

export interface StaffUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  suspended: boolean;
  suspend_reason?: string;
  created_at: string;
}

export interface LoginAttemptRow {
  id: string;
  email: string;
  attempted_role: string;
  attempt_count: number;
  first_seen_at: string;
  last_seen_at: string;
  converted: boolean;
}

export function useStaffUsers(q = '', enabled = true) {
  return useQuery<{ users: StaffUserRow[] }>({
    queryKey: ['admin-staff-users', q],
    queryFn: () => api(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    enabled,
  });
}

export function useCreateStaffUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; name: string; role: string }) =>
      api<StaffUserRow>(`/admin/users`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-staff-users'] }),
  });
}

export function useUpdateStaffUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; suspend?: boolean; reason?: string }) =>
      api<{ status?: string }>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-staff-users'] }),
  });
}

export function useDeleteStaffUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-staff-users'] }),
  });
}

export function useLoginAttempts(role: 'college' | 'guide', enabled = true) {
  return useQuery<{ attempts: LoginAttemptRow[] }>({
    queryKey: ['admin-login-attempts', role],
    queryFn: () => api(`/admin/login-attempts?role=${role}`),
    enabled,
  });
}

// ─── Site Pages (migrations 083/084) ─────────────────────────────────────────

export interface SitePageSummary {
  key: string;
  title: string;
  route: string;
  version: string;
  effective_date: string;
  published_by?: string;
  updated_at?: string;
  is_current: boolean;
}

export interface SitePageDoc {
  id: string;
  doc_type: string;
  version: string;
  effective_date: string;
  content: string;
  published_by?: string;
  is_current: boolean;
}

export interface SitePageDetail {
  page: SitePageDoc;
  title: string;
  route: string;
  content_html: boolean;
}

export function useSitePages(enabled = true) {
  return useQuery<{ pages: SitePageSummary[] }>({
    queryKey: ['admin-site-pages'],
    queryFn: () => api('/admin/site-pages'),
    enabled,
  });
}

export function useSitePage(key: string, enabled = true) {
  return useQuery<SitePageDetail>({
    queryKey: ['admin-site-page', key],
    queryFn: () => api(`/admin/site-pages/${key}`),
    enabled: enabled && key.length > 0,
  });
}

export function useSiteHistory(key: string, enabled = true) {
  return useQuery<{ history: SitePageDoc[] }>({
    queryKey: ['admin-site-history', key],
    queryFn: () => api(`/admin/site-pages/${key}/history`),
    enabled: enabled && key.length > 0,
  });
}

// Invalidate the admin list/detail/history and the public ['legal', key] cache
// so the live page reflects a publish without a manual refresh.
function invalidateSitePage(qc: ReturnType<typeof useQueryClient>, key: string) {
  qc.invalidateQueries({ queryKey: ['admin-site-pages'] });
  qc.invalidateQueries({ queryKey: ['admin-site-page', key] });
  qc.invalidateQueries({ queryKey: ['admin-site-history', key] });
  qc.invalidateQueries({ queryKey: ['legal', key] });
}

export function usePublishSitePage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { key: string; content_html: string; version: string; effective_date: string }) =>
      api<{ page: SitePageDoc }>('/admin/site-pages/publish', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: (_data, vars) => invalidateSitePage(qc, vars.key),
  });
}

export function useCompanyProfileAdmin(enabled = true) {
  return useQuery<{ profile: CompanyProfile }>({
    queryKey: ['admin-company-profile'],
    queryFn: () => api('/admin/company-profile'),
    enabled,
  });
}

export function useUpdateCompanyProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (profile: CompanyProfile) =>
      api<{ profile: CompanyProfile }>('/admin/company-profile', {
        method: 'PUT',
        body: JSON.stringify({ profile }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-company-profile'] });
      qc.invalidateQueries({ queryKey: ['company-profile'] });
    },
  });
}


// ─── Sponsor campaign moderation (V16, migration 117) ────────────────────────
// Shared by Super Admin and Support: reads are admin/support; the decision is
// enforced server-side (admin/support roles per the sponsor SQL function).
export interface AdminSponsorCampaign {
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
  status: string;
  moderation_note?: string;
  created_at: string;
  clicks: number;
}

export function useAdminSponsorCampaigns(enabled = true, status = 'all') {
  const suffix = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return useQuery<{ campaigns: AdminSponsorCampaign[] }>({
    queryKey: ['admin-sponsor-campaigns', status],
    queryFn: () => api(`/admin/sponsor-campaigns${suffix}`),
    enabled,
  });
}

export function useModerateSponsorCampaign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: 'approve' | 'reject'; note: string }) =>
      api<{ status: string; released: number }>(`/admin/sponsor-campaigns/${id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ decision, note }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-sponsor-campaigns'] });
      qc.invalidateQueries({ queryKey: ['college-sponsor-campaigns'] });
      qc.invalidateQueries({ queryKey: ['college-sponsor'] });
    },
  });
}

export interface AdminAuditRow {
  id: string;
  user_email: string | null;
  role: string | null;
  action: string;
  resource: string;
  result: string;
  created_at: string;
}

export function useAdminAuditLog(filter: { q?: string; role?: string; result?: string } = {}, enabled = true) {
  const params = new URLSearchParams();
  if (filter.q) params.set('q', filter.q);
  if (filter.role) params.set('role', filter.role);
  if (filter.result) params.set('result', filter.result);
  const qs = params.toString();
  return useQuery<{ audit_log: AdminAuditRow[]; total: number }>({
    queryKey: ['admin-audit-log', qs],
    queryFn: () => api(`/admin/audit-log${qs ? `?${qs}` : ''}`),
    enabled,
  });
}

export interface AdminQuestionRow {
  id: string;
  from_email: string;
  to_user_email: string;
  to_college_id: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export function useAdminQuestions(enabled = true) {
  return useQuery<{ questions: AdminQuestionRow[] }>({
    queryKey: ['admin-questions'],
    queryFn: () => api('/admin/questions'),
    enabled,
  });
}

export interface AdminModuleRelease {
  key: string;
  enabled: boolean;
  reason: string;
  updated_by: string | null;
  updated_by_email: string | null;
  updated_at: string;
}

export function useAdminModuleReleases(enabled = true) {
  return useQuery<{ modules: AdminModuleRelease[] }>({
    queryKey: ['admin-module-releases'],
    queryFn: () => api('/admin/module-releases'),
    enabled,
  });
}

export function useToggleModuleRelease() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, enabled, reason }: { key: string; enabled: boolean; reason: string }) =>
      api(`/admin/module-releases/${encodeURIComponent(key)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled, reason }),
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-module-releases'] }),
        qc.invalidateQueries({ queryKey: ['module-flags'] }),
      ]);
    },
  });
}
