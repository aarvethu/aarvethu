 // QueryProvider — TanStack Query context for the client.
 // client-web-architecture.md §5.1: TanStack Query replaces the reference's db object.
 // client-web-architecture.md §6.1ag: query/mutation caches report a failed
 // request to the incident pipeline exactly once per fingerprint (reportIncident
 // dedupes), after the built-in retry policy is exhausted. The retry policy
 // itself is unchanged.
 'use client';
 import React, { useState } from 'react';
 import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from '@tanstack/react-query';
 import { ApiError, ApiTransportError, RateLimitError } from '@/lib/api-client';
 import { reportIncident } from '@/lib/incident';

 function describe(error: unknown): { message: string; errorType: string; severity: 'warn' | 'error' | 'critical' } {
   if (error instanceof RateLimitError) {
     return { message: error.message, errorType: 'rate_limited', severity: 'warn' };
   }
   if (error instanceof ApiError) {
     return {
       message: error.message,
       errorType: `api_${error.status}`,
       severity: error.status >= 500 ? 'error' : 'warn',
     };
   }
   if (error instanceof ApiTransportError) {
     return { message: error.message, errorType: `transport_${error.kind}`, severity: 'error' };
   }
   if (error instanceof Error) {
     return { message: error.message, errorType: 'query_error', severity: 'error' };
   }
   return { message: 'Unknown query error', errorType: 'query_error', severity: 'error' };
 }

 function reportQueryError(error: unknown): void {
   const { message, errorType, severity } = describe(error);
   reportIncident({ message, errorType, severity, component: 'query-provider' });
 }

 export function QueryProvider({ children }: { children: React.ReactNode }) {
   const [client] = useState(
     () =>
       new QueryClient({
         queryCache: new QueryCache({
           onError: (error) => reportQueryError(error),
         }),
         mutationCache: new MutationCache({
           onError: (error) => reportQueryError(error),
         }),
         defaultOptions: {
           queries: {
             staleTime: 60_000, // 1 minute — matches server cache TTL
             refetchOnWindowFocus: false,
             // A 4xx is deterministic within its window — retrying a 401/403
             // only burns rate-limit quota. A 429, however, is transient: retry
             // a safe read up to twice, waiting the server's Retry-After. A
             // long Retry-After (a saturated window) is not worth blocking a
             // query for; surface it and let the user see the friendly state.
             retry: (failureCount, error) => {
               if (error instanceof RateLimitError) {
                 return error.retryAfterMs > 0 && error.retryAfterMs <= 5000 && failureCount < 2;
               }
               if (error instanceof ApiError) {
                 return error.status >= 500 && failureCount < 3;
               }
               return failureCount < 3;
             },
             retryDelay: (attemptIndex, error) => {
               if (error instanceof RateLimitError && error.retryAfterMs > 0) {
                 return error.retryAfterMs;
               }
               return Math.min(1000 * 2 ** attemptIndex, 30_000);
             },
           },
         },
       }),
   );
   return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
 }
