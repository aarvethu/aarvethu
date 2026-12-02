"use client";
// use-catalogue.ts — the single read path for the sample partner catalogue.
//
// The partner APIs are not built yet, so these hooks stand in for them and keep
// the real query shape: loading, data, error and retry. Replace the loader with
// an api() call when the learning/career endpoints ship; the pages do not need
// to change. Set NEXT_PUBLIC_MOCK_CATALOGUE_FAIL=1 to exercise the error state.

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

const FAIL = process.env.NEXT_PUBLIC_MOCK_CATALOGUE_FAIL === "1";

function useMockQuery<T>(load: () => T): QueryState<T> {
  const [data, setData] = useState<T | null>(() => (FAIL ? null : load()));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(FAIL ? "The catalogue could not be loaded." : null);

  const retry = useCallback(() => {
    if (!FAIL) return;
    setLoading(true);
    setError(null);
    window.setTimeout(() => {
      setError("The catalogue could not be loaded.");
      setLoading(false);
    }, 300);
  }, []);

  return { data, loading, error, retry };
}

export function useLearningProgrammes(): QueryState<LearningProgramme[]> {
  return useMockQuery(() => LEARNING_PROGRAMMES);
}

export function useCareerOpportunities(): QueryState<CareerOpportunity[]> {
  return useMockQuery(() => CAREER_OPPORTUNITIES);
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
      setResult(
        record
          ? { state: "found", record }
          : { state: "missing" },
      );
      setChecking(false);
    }, 500);
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setChecking(false);
  }, []);

  return { result, checking, check, reset };
}
