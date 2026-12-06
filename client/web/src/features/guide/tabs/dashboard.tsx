"use client";
import { StudentCard } from "@/components/ui/student-card";
import { StudentSkeleton } from "@/components/ui/student-feedback";
import { useCRM, useGuideLeads, useWallet } from "../hooks";
export function DashboardTab() {
  const acquired = useGuideLeads(true),
    open = useGuideLeads(),
    crm = useCRM(),
    wallet = useWallet();
  if ([acquired, open, crm, wallet].some((q) => q.isLoading))
    return <StudentSkeleton className="h-48 rounded-[32px]" />;
  const stats = [
    ["Credits", wallet.data?.balance || 0],
    [
      "Free leads used",
      `${acquired.data?.free_leads_used ?? 0} / ${acquired.data?.free_leads_limit ?? 10}`,
    ],
    ["Leads acquired", acquired.data?.count || 0],
    [
      "Active students",
      crm.data?.students.filter((s) => !["won", "lost"].includes(s.stage))
        .length || 0,
    ],
    [
      "Open guidance leads",
      open.data?.leads.filter((l) => l.guidance_request_id).length || 0,
    ],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(([label, value]) => (
        <StudentCard key={label} className="p-6">
          <p className="text-[11px] font-bold uppercase tracking-wide text-lumina-muted-foreground">
            {label}
          </p>
          <p className="mt-2 text-3xl font-bold">{value}</p>
        </StudentCard>
      ))}
    </div>
  );
}
