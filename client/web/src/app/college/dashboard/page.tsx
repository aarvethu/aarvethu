// College dashboard — home route for college partners (top-bar homeMap:
// college → /college/dashboard). The 16-tab college portal: thin orchestrator
// CollegeArea renders the tab matching ?tab= (default: analytics —
// user-directed 2026-09-20; reference L1231 was overview). College-role only;
// real GET /college/portal payload.
'use client';
import { Suspense } from 'react';
import { ConsoleRouteLoading } from '@/components/console-route-loading';
import { CollegeArea } from '@/features/college/college-area';

export default function CollegeDashboardPage() {
  return <Suspense fallback={<ConsoleRouteLoading />}><CollegeArea /></Suspense>;
}
