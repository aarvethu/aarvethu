"use client";
// Shared error decoding for the HTTP slice store: every server rejection is
// surfaced as the stable coded `ApiError` the screens branch on.
import { ApiError } from "@/services/errors";

export function codeOf(e: unknown): string {
  return e instanceof ApiError ? e.code : "NETWORK";
}

export function isCode(e: unknown, ...codes: string[]): boolean {
  return e instanceof ApiError && codes.includes(e.code);
}

export function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
