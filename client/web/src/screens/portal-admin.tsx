"use client";
import { Suspense, type ComponentType } from "react";
import { Activity, BadgeCheck, BarChart3, Bot, Building2, CalendarClock, ClipboardList, CreditCard, FileCheck2, FileText, Flag, Gauge, GraduationCap, HandCoins, Handshake, History, Image, KeyRound, Landmark, LifeBuoy, ListTree, Megaphone, MessageSquareWarning, Route as RouteIcon, ScrollText, Send, ShieldCheck, Sparkles, Star, TrendingUp, UserCog, Users, Wallet } from "lucide-react";
import { Shell, type NavGroup } from "@/kit/shell";
import { Empty, Go, useNow } from "@/kit/ui";
import { Button } from "@/components/ui/button";
import { useDb } from "@/services";
import { AdminAnalytics, AdminOverview, ApplicationsOps, CompanyOps, LoginsOps, ReleasesOps, UsersOps, adminQueues } from "@/screens/admin1";
import { CatalogOps, ContractsOps, GrowthOps, HubsOps, LandingOps, PricingOps, RoutingOps, TrustOps } from "@/screens/admin2";
import { CollegesOps } from "@/screens/ops/colleges";
import { MappingRequestsOps } from "@/screens/ops/mappings";
import { PartnerKycOps, PartnerRequestsOps, PublicationOps } from "@/screens/ops/partners";
import { GuideVerificationOps } from "@/screens/ops/guides";
import { PaymentsOps, PayoutsOps } from "@/screens/ops/money";
import { ClaimsOps } from "@/screens/ops/claims";
import { GrievancesOps, HandoffsOps, ReviewsOps, SlaOps, TicketsOps } from "@/screens/ops/desk";
import { AuditOps, CampaignsOps, IncidentsOps, NilaOps, SitePagesOps, StudentsOps } from "@/screens/ops/desk2";

const SECTIONS: Record<string, ComponentType> = {
  overview: AdminOverview,
  analytics: AdminAnalytics,
  handoffs: HandoffsOps,
  colleges: CollegesOps,
  "mapping-requests": MappingRequestsOps,
  "partner-requests": PartnerRequestsOps,
  "partner-kyc": PartnerKycOps,
  publication: PublicationOps,
  students: StudentsOps,
  applications: ApplicationsOps,
  payments: PaymentsOps,
  payouts: PayoutsOps,
  "guide-verification": GuideVerificationOps,
  "guide-routing": RoutingOps,
  "external-admissions": ClaimsOps,
  grievances: GrievancesOps,
  tickets: TicketsOps,
  reviews: ReviewsOps,
  sponsor: CampaignsOps,
  sla: SlaOps,
  nila: NilaOps,
  catalog: CatalogOps,
  growth: GrowthOps,
  pricing: PricingOps,
  trust: TrustOps,
  contracts: ContractsOps,
  "site-pages": SitePagesOps,
  partners: LandingOps,
  releases: ReleasesOps,
  hubs: HubsOps,
  users: UsersOps,
  "login-attempts": LoginsOps,
  "audit-log": AuditOps,
  incidents: IncidentsOps,
  company: CompanyOps,
};

export function AdminPortal({ section }: { section: string }) {
  const db = useDb();
  const now = useNow(60_000);
  const q = adminQueues(db, now);
  const n = (i: number) => q[i]?.count ?? 0;
  const S = SECTIONS[section];
  const groups: NavGroup[] = [
    {
      items: [
        { id: "overview", label: "Home", icon: Gauge },
        { id: "analytics", label: "Analytics", icon: BarChart3 },
        { id: "handoffs", label: "Handovers", icon: Send, count: n(9), alert: (q[9]?.breached ?? 0) > 0 },
      ],
    },
    {
      label: "Getting started",
      items: [
        { id: "partner-requests", label: "Partner requests", icon: Handshake, count: n(0) },
        { id: "partner-kyc", label: "Partner proofs", icon: FileCheck2, count: n(1) },
        { id: "publication", label: "Publishing", icon: BadgeCheck, count: n(2) },
        { id: "colleges", label: "Colleges", icon: Building2, count: n(3) },
        { id: "mapping-requests", label: "Guide college requests", icon: Building2, count: n(4) },
        { id: "guide-verification", label: "Guide checks", icon: ShieldCheck, count: n(4) },
        { id: "guide-routing", label: "Guide matching", icon: RouteIcon },
      ],
    },
    {
      label: "Admissions and money",
      items: [
        { id: "applications", label: "Applications", icon: ClipboardList },
        { id: "students", label: "Students", icon: Users },
        { id: "payments", label: "Payments", icon: CreditCard, count: n(5) },
        { id: "payouts", label: "Payouts", icon: HandCoins, count: n(7) },
        { id: "external-admissions", label: "Direct admissions", icon: GraduationCap, count: n(6), alert: (q[6]?.breached ?? 0) > 0 },
      ],
    },
    {
      label: "Care",
      items: [
        { id: "tickets", label: "Tickets and questions", icon: LifeBuoy },
        { id: "sla", label: "Late tasks", icon: CalendarClock },
        { id: "grievances", label: "Complaints", icon: MessageSquareWarning, count: n(8), alert: true },
        { id: "reviews", label: "Reviews", icon: Star },
        { id: "nila", label: "Bot answers", icon: Bot },
        { id: "sponsor", label: "Sponsored ads", icon: Megaphone },
      ],
    },
    {
      label: "Rules and content",
      items: [
        { id: "trust", label: "Score rules", icon: Landmark },
        { id: "pricing", label: "Fees and refunds", icon: Wallet },
        { id: "growth", label: "Levels and points", icon: TrendingUp },
        { id: "catalog", label: "Course catalogue", icon: ListTree },
        { id: "contracts", label: "Agreements", icon: ScrollText },
        { id: "site-pages", label: "Site and legal pages", icon: FileText },
        { id: "partners", label: "Home page partners", icon: Image },
        { id: "releases", label: "Features on/off", icon: Flag },
        { id: "hubs", label: "Career and learning", icon: Sparkles },
      ],
    },
    {
      label: "Platform",
      items: [
        { id: "users", label: "Staff accounts", icon: UserCog },
        { id: "login-attempts", label: "Sign-in attempts", icon: KeyRound },
        { id: "audit-log", label: "Activity log", icon: History },
        { id: "incidents", label: "Error reports", icon: Activity, count: db.incidents.filter((i) => i.status === "unresolved" && i.severity === "critical").length, alert: true },
        { id: "company", label: "Company profile", icon: Building2 },
      ],
    },
  ];
  return (
    <Suspense fallback={null}>
      <Shell surface="admin" base="/admin" section={section} groups={groups} need={["admin"]} roleLabel="Super Admin" cmdk>
        {S ? (
          <S key={section} />
        ) : (
          <div className="p-8">
            <Empty title="This section doesn't exist" hint="Use the menu or press ⌘K to jump to a section." action={<Button asChild><Go href="/admin/overview">Back to home</Go></Button>} />
          </div>
        )}
      </Shell>
    </Suspense>
  );
}
