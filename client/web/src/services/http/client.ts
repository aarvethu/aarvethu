"use client";
// HTTP adapter transport. Delegates to the shared api-client (cookies, CSRF,
// X-Request-ID, retries) and converts its ApiError into the services ApiError
// carrying the server's stable code.
import { api, ApiError as GatewayApiError } from "@/lib/api-client";
import { ApiError } from "@/services/errors";

function toServicesError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (e instanceof GatewayApiError) {
    const body = e.body as { code?: string; error?: string; message?: string } | undefined;
    const code = body?.code ?? `HTTP_${e.status}`;
    const message = body?.error ?? body?.message ?? e.message;
    return new ApiError(code, message, e.status);
  }
  return new ApiError("NETWORK", e instanceof Error ? e.message : String(e), 0);
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await api<T>(path, init);
  } catch (e) {
    throw toServicesError(e);
  }
}

export const http = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(data ?? {}) }),
  patch: <T>(path: string, data?: unknown) => request<T>(path, { method: "PATCH", body: JSON.stringify(data ?? {}) }),
  put: <T>(path: string, data?: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(data ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};
