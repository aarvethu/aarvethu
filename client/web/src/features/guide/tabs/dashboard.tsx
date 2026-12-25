"use client";
import { StudentCard } from "@/components/ui/student-card";
import { StudentSkeleton } from "@/components/ui/student-feedback";
import { guideDashboardStats } from "../dashboard-stats";
import { useCRM, useGuideLeads, useWallet } from "../hooks";
export function DashboardTab() {
  const acquired = useGuideLeads(true),
    open = useGuideLeads(),
    crm = useCRM(),
    wallet = useWallet();
  if ([acquired, open, crm, wallet].some((q) => q.isLoading))
    return <StudentSkeleton className="h-48 rounded-[32px]" />;
  const stats = guideDashboardStats({
    credits: wallet.data?.balance,
    leadsAcquired: acquired.data?.count,
    activeStudents: crm.data?.students.filter(
      (s) => !["won", "lost"].includes(s.stage),
    ).length,
    openGuidanceLeads: open.data?.leads.filter((l) => l.guidance_request_id)
      .length,
  });
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(({ label, value }) => (
        <StudentCard key={label} className="p-6">
          <p className="text-[11px] font-medium text-lumina-muted-foreground">
            {label}
          </p>
          <p className="mt-2 text-3xl font-bold">{value}</p>
        </StudentCard>
      ))}
    </div>
  );
}
