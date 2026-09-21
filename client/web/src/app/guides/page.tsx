"use client";
import { Suspense } from "react";
import { ConsoleRouteLoading } from "@/components/console-route-loading";
import { StudentGuides } from "@/features/student/guides";
export default function GuidesPage() {
  return (
    <Suspense fallback={<ConsoleRouteLoading />}>
      <StudentGuides />
    </Suspense>
  );
}
