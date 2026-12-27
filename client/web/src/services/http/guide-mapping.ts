"use client";
// HTTP adapters for the multi-stage guide-college mapping workflow and
// unlisted-college requests (migration 152). Uses the shared api-client
// transport (cookies, CSRF, X-Request-ID, retries, RateLimitError, ApiError).
import { api, apiUploadForm } from "@/lib/api-client";

export interface MappingRequestPayload {
  college_id: string;
  connection_type: string;
  languages: string[];
  capacity_bucket: string;
  reply_time_bucket: string;
  context_note: string;
  course_ids: string[];
  pledge_accepted: boolean;
}

export interface UnlistedRequestPayload {
  college_name: string;
  city_district: string;
  course_stream: string;
  website_url: string;
}

export const mappingHttp = {
  createRequest: (payload: MappingRequestPayload) =>
    api<{ id: string; status: string }>("/guide/college-mappings/requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  uploadProof: (id: string, file: File) =>
    apiUploadForm<{ proof_ref: string; mime: string; size: number }>(
      `/guide/college-mappings/${id}/proof`,
      {},
      file,
    ),
  reply: (id: string, note: string) =>
    api<{ id: string; status: string }>(`/guide/college-mappings/${id}/reply`, {
      method: "POST",
      body: JSON.stringify({ note }),
    }),
  supportReview: (id: string, recommendation: string, note: string) =>
    api<{ id: string; status: string }>(`/support/guide-mappings/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ recommendation, note }),
    }),
  adminDecide: (id: string, decision: "approve" | "reject", reason: string, cooldownDays = 0) =>
    api<{ id: string; status: string }>(`/admin/guide-mappings/${id}/decide`, {
      method: "POST",
      body: JSON.stringify({ decision, reason, cooldown_days: cooldownDays }),
    }),
  createUnlisted: (payload: UnlistedRequestPayload) =>
    api<{ id: string; status: string }>("/guide/unlisted-college-requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listUnlisted: () =>
    api<{ requests: Array<Record<string, unknown>> }>("/guide/unlisted-college-requests"),
};
