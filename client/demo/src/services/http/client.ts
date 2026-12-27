"use client";
// Demo transport. The standalone demo has no backend: every request is served
// by the local mock API backed by the seeded store in src/data.
import { ApiError } from "@/services/errors";
import { mockFetch } from "@/lib/mock-api";

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await mockFetch(path, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const code = (body && (body.code as string)) || `HTTP_${res.status}`;
    const message = (body && (body.error || body.message)) || res.statusText;
    throw new ApiError(code, message, res.status);
  }
  return body as T;
}

export const http = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(data ?? {}) }),
  patch: <T>(path: string, data?: unknown) => request<T>(path, { method: "PATCH", body: JSON.stringify(data ?? {}) }),
  put: <T>(path: string, data?: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(data ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
