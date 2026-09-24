 // QueryProvider — TanStack Query context for the client.
 // client-web-architecture.md §5.1: TanStack Query replaces the reference's db object.
 // QueryProvider — TanStack Query context for the client.
 // client-web-architecture.md §5.1: TanStack Query replaces the reference's db object.
 'use client';
 import React, { useState } from 'react';
 import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
 import { ApiError } from '@/lib/api-client';

 export function QueryProvider({ children }: { children: React.ReactNode }) {
   const [client] = useState(
     () =>
       new QueryClient({
         defaultOptions: {
           queries: {
             staleTime: 60_000, // 1 minute — matches server cache TTL
             refetchOnWindowFocus: false,
             // A 4xx is deterministic within its window — retrying a 429/401/403
             // only burns rate-limit quota and can keep a saturated window
             // saturated. Retry only transient server (5xx) errors; transport
             // errors are already retried inside api(). §5.1.
             retry: (failureCount, error) => {
               if (error instanceof ApiError) {
                 return error.status >= 500 && failureCount < 3;
               }
               return failureCount < 3;
             },
           },
         },
       }),
   );
   return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
 }
