"use client";
import Link from "next/link";
import { StudentCard } from "@/components/ui/student-card";
import { StudentSkeleton } from "@/components/ui/student-feedback";
import { StatusBadge } from "@/components/ui/status-badge";
import { guideDashboardStats } from "../dashboard-stats";
import { useCRM, useGuideLeads, useGuideOnboarding, useWallet } from "../hooks";

export function DashboardTab() {
  const acquired = useGuideLeads(true),
    open = useGuideLeads(),
    crm = useCRM(),
    wallet = useWallet();
  const verification = useGuideOnboarding();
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
  const status = verification.data?.verification_status;
  const activeStudents = crm.data?.students.filter(
    (s) => !["won", "lost"].includes(s.stage),
  ).slice(0, 5) ?? [];
  return (
    <div className="space-y-4">
      {status && status !== "approved" && (
        <StudentCard className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <StatusBadge status={status} />
            <span className="text-sm text-slate-700">Finish verification to activate your public profile.</span>
          </div>
          <Link href="/guide/dashboard?tab=verification" className="inline-flex min-h-[40px] items-center rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white">
            Open verification
          </Link>
        </StudentCard>
      )}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 items-stretch">
        {stats.map(({ label, value }) => (
          <StudentCard key={label} className="p-3.5 sm:p-4">
            <p className="text-[11px] font-medium text-slate-600">{label}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">{value}</p>
          </StudentCard>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          <StudentCard className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Leads inbox</h2>
              <Link href="/guide/dashboard?tab=leads" className="text-sm font-semibold text-blue-700">Open inbox</Link>
            </div>
            {(open.data?.leads ?? []).slice(0, 5).map((l: any) => (
              <div key={l.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span className="truncate text-sm font-medium">{l.student_name ?? l.subject ?? "Guidance lead"}</span>
                <StatusBadge status={l.status ?? "open"} />
              </div>
            ))}
            {(open.data?.leads ?? []).length === 0 && (
              <p className="text-sm text-slate-600">No open leads yet. New consented leads appear here.</p>
            )}
          </StudentCard>
          <StudentCard className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Active students</h2>
            {activeStudents.length === 0 ? (
              <p className="text-sm text-slate-600">No active students yet.</p>
            ) : activeStudents.map((s: any) => (
              <div key={s.id ?? s.email} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <span className="truncate text-sm">{s.name ?? s.email}</span>
                <StatusBadge status={s.stage} />
              </div>
            ))}
          </StudentCard>
        </div>
        <StudentCard className="lg:col-span-4 space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">Quick actions</h2>
          {[
            ["Browse leads", "/guide/dashboard?tab=leads"],
            ["My CRM", "/guide/dashboard?tab=crm"],
            ["Wallet", "/guide/dashboard?tab=wallet"],
            ["My colleges", "/guide/dashboard?tab=my-colleges"],
            ["Referrals", "/guide/dashboard?tab=referrals"],
          ].map(([label, href]) => (
            <Link key={href} href={href} className="flex min-h-[40px] items-center rounded-xl bg-slate-50 px-3 text-sm font-semibold">
              {label}
            </Link>
          ))}
        </StudentCard>
      </div>
    </div>
  );
}
