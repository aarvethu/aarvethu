"use client";
// use-catalogue.ts — the single read path for the partner catalogue.
//
// The learning/career APIs are not built yet; these hooks keep the real query
// shape (loading, data, error, retry) so pages switch to api() calls without
// changes. No mock-failure environment flag is read here.

import { useCallback, useState } from "react";
import {
  CAREER_OPPORTUNITIES,
  LEARNING_PROGRAMMES,
  lookupCertificate,
  type CareerOpportunity,
  type CertificateRecord,
  type LearningProgramme,
} from "@/lib/partner-catalogue";

export type QueryState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
};

function useCatalogueQuery<T>(load: () => T): QueryState<T> {
  const [data] = useState<T | null>(() => load());
  const [loading] = useState(false);
  const [error] = useState<string | null>(null);
  const retry = useCallback(() => {}, []);
  return { data, loading, error, retry };
}

export function useLearningProgrammes(): QueryState<LearningProgramme[]> {
  return useCatalogueQuery(() => LEARNING_PROGRAMMES);
}

export function useCareerOpportunities(): QueryState<CareerOpportunity[]> {
  return useCatalogueQuery(() => CAREER_OPPORTUNITIES);
}

export type CertificateLookup =
  | { state: "found"; record: CertificateRecord }
  | { state: "invalid" }
  | { state: "missing" };

export function useCertificateLookup(): {
  result: CertificateLookup | null;
  checking: boolean;
  check: (code: string) => void;
  reset: () => void;
} {
  const [result, setResult] = useState<CertificateLookup | null>(null);
  const [checking, setChecking] = useState(false);

  const check = useCallback((code: string) => {
    setChecking(true);
    setResult(null);
    window.setTimeout(() => {
      const record = lookupCertificate(code);
      setResult(record ? { state: "found", record } : { state: "missing" });
      setChecking(false);
    }, 500);
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setChecking(false);
  }, []);

  return { result, checking, check, reset };
}
