"use client";
// Slice 0: canonical catalog + reference data HTTP clients. Every call goes
// through the shared api-client transport (request() in services/http/client).
import { request } from "./client";

export interface ReferenceDistrict {
  id: number;
  state: string;
  name: string;
}

export interface ReferenceCity {
  id: number;
  state: string;
  district: string;
  name: string;
}

export interface CourseDefinition {
  id: string;
  discipline: string;
  degree: string;
  branch: string;
  shortform: string;
  level: string;
  duration: string;
  active: boolean;
  sort_order: number;
  offering_count: number;
}

export interface CourseDefinitionsResponse {
  definitions: CourseDefinition[];
  levels: Record<string, string>;
}

export function listDistricts(): Promise<{ items: ReferenceDistrict[] }> {
  return request("/reference/districts");
}

export function listCities(filter?: { state?: string; district?: string }): Promise<{ items: ReferenceCity[] }> {
  const qs = new URLSearchParams();
  if (filter?.state) qs.set("state", filter.state);
  if (filter?.district) qs.set("district", filter.district);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request(`/reference/cities${suffix}`);
}

export function listListingTypes(): Promise<{ items: string[] }> {
  return request("/reference/listing-types");
}

export function listCourseDefinitions(): Promise<CourseDefinitionsResponse> {
  return request("/course-definitions");
}

export interface CollegeSearchParams {
  q?: string;
  state?: string;
  district?: string;
  city?: string;
  stream?: string;
  page?: number;
  limit?: number;
}

export interface CollegeSearchPage {
  colleges: Record<string, unknown>[];
  total?: number;
  page?: number;
  limit?: number;
}

/** Public college search (GET /api/colleges) — passthrough of the server DTO. */
export function searchColleges(params: CollegeSearchParams = {}): Promise<CollegeSearchPage> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request(`/colleges${suffix}`);
}
