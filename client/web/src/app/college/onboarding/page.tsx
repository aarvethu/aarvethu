// College onboarding — the post-registration destination for a new college
// partner (reference nav("college-onboarding"), aarvethu-app-v8.html:1211).
// Maps to CollegeArea's analytics-first portal home (user-directed 2026-09-20;
// reference L1231 was overview). College-role only; renders the real
// GET /college/portal payload.
'use client';
import { Suspense } from 'react';
import { ConsoleRouteLoading } from '@/components/console-route-loading';
import { CollegeArea } from '@/features/college/college-area';

export default function CollegeOnboardingPage() {
  return <Suspense fallback={<ConsoleRouteLoading />}><CollegeArea /></Suspense>;
}
