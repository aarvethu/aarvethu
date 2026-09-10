 // QueryProvider — TanStack Query context for the client.
 // client-architecture.md §5.1: TanStack Query replaces the reference's db object.
 'use client';
 import React, { useState } from 'react';
 import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
 
 export function QueryProvider({ children }: { children: React.ReactNode }) {
   const [client] = useState(
     () =>
       new QueryClient({
         defaultOptions: {
           queries: {
             staleTime: 60_000, // 1 minute — matches server cache TTL
             refetchOnWindowFocus: false,
           },
         },
       }),
   );
   return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
 }

(End of file - total 20 lines)