// Consultant Platform master plan Phase 1: guide console entry route.
"use client";

import { Suspense } from "react";
import { ConsoleRouteLoading } from "@/components/console-route-loading";
import { GuideArea } from "@/features/guide/guide-area";

export default function GuideDashboardPage() {
  return (
    <Suspense fallback={<ConsoleRouteLoading />}>
      <GuideArea />
    </Suspense>
  );
}
