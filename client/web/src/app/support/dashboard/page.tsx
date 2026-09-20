 // Support dashboard — home route for support staff (top-bar homeMap:
 // support → /support/dashboard). Renders the SupportArea console (reference
 // SupportArea L1376–1383). Support-role only.
 'use client';
 import { Suspense } from 'react';
 import { ConsoleRouteLoading } from '@/components/console-route-loading';
 import { SupportArea } from '@/features/support/support-area';
 
 export default function SupportDashboardPage() {
   return <Suspense fallback={<ConsoleRouteLoading list />}><SupportArea /></Suspense>;
 }
