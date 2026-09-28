 // QueryProvider — TanStack Query context for the client.
 // client-web-architecture.md §5.1: TanStack Query replaces the reference's db object.
 // QueryProvider — TanStack Query context for the client.
 // client-web-architecture.md §5.1: TanStack Query replaces the reference's db object.
 'use client';
 import React, { useState } from 'react';
 import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
 import { ApiError, RateLimitError } from '@/lib/api-client';

 export function QueryProvider({ children }: { children: React.ReactNode }) {
   const [client] = useState(
     () =>
       new QueryClient({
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
