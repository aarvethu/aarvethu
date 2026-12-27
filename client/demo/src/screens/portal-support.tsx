"use client";
import { Suspense, type ComponentType } from "react";
import { Activity, Bot, Building2, CalendarClock, FileCheck2, FileText, GraduationCap, Handshake, Inbox, LifeBuoy, Megaphone, MessageSquareWarning, Receipt, Scale, Send, ShieldCheck, Star, UserRound, Users } from "lucide-react";
import { Shell, type NavGroup } from "@/kit/shell";
import { Empty, Go, Page, useNow } from "@/kit/ui";
import { Button } from "@/components/ui/button";
import { useDb } from "@/services";
import { SupportInbox, supportQueues } from "@/screens/support";
import { CollegesOps } from "@/screens/ops/colleges";
import { MappingRequestsOps } from "@/screens/ops/mappings";
import { PartnerKycOps, PartnerRequestsOps } from "@/screens/ops/partners";
import { GuideVerificationOps, GuidesAdminOps } from "@/screens/ops/guides";
import { PaymentsOps, RefundsOps } from "@/screens/ops/money";
import { ClaimsOps } from "@/screens/ops/claims";
import { GrievancesOps, HandoffsOps, ReviewsOps, SlaOps, TicketsOps } from "@/screens/ops/desk";
import { CampaignsOps, IncidentsOps, NilaOps, SitePagesOps, StudentsOps } from "@/screens/ops/desk2";

const SECTIONS: Record<string, ComponentType> = {
  inbox: SupportInbox,
  tickets: TicketsOps,
  sla: SlaOps,
  "partner-requests": PartnerRequestsOps,
  "partner-kyc": PartnerKycOps,
  "guide-verification": GuideVerificationOps,
  guides: GuidesAdminOps,
  colleges: CollegesOps,
  "mapping-requests": MappingRequestsOps,
  students: StudentsOps,
  refunds: RefundsOps,
  disputes: PaymentsOps,
  "external-admissions": ClaimsOps,
  grievances: GrievancesOps,
  nila: NilaOps,
  reviews: ReviewsOps,
  sponsor: CampaignsOps,
  handoffs: HandoffsOps,
  "site-pages": SitePagesOps,
  incidents: IncidentsOps,
};

export function SupportPortal({ section }: { section: string }) {
  const db = useDb();
  const now = useNow(60_000);
  const q = supportQueues(db, now);
  const S = SECTIONS[section];
  const c = (i: number) => ({ count: q[i]?.count ?? 0, alert: (q[i]?.breached ?? 0) > 0 });
  const groups: NavGroup[] = [
    {
      items: [
        { id: "inbox", label: "Inbox", icon: Inbox },
        { id: "tickets", label: "Tickets", icon: LifeBuoy, ...c(0) },
        { id: "sla", label: "Late tasks", icon: CalendarClock, ...c(1) },
        { id: "handoffs", label: "Handovers", icon: Send, ...c(11) },
      ],
    },
    {
      label: "Review queues",
      items: [
        { id: "partner-requests", label: "Partner requests", icon: Handshake, ...c(2) },
        { id: "partner-kyc", label: "Partner evidence", icon: FileCheck2, ...c(3) },
        { id: "guide-verification", label: "Guide checks", icon: ShieldCheck, ...c(4) },
        { id: "refunds", label: "Refunds", icon: Receipt, ...c(5) },
        { id: "external-admissions", label: "Direct admissions", icon: GraduationCap, ...c(6) },
        { id: "grievances", label: "Complaints", icon: MessageSquareWarning, ...c(7) },
        { id: "disputes", label: "Payments and disputes", icon: Scale },
      ],
    },
    {
      label: "Catalogue and people",
      items: [
        { id: "colleges", label: "Colleges", icon: Building2 },
        { id: "mapping-requests", label: "Guide college requests", icon: Building2 },
        { id: "guides", label: "Guides", icon: UserRound },
        { id: "students", label: "Students", icon: Users },
      ],
    },
    {
      label: "Content",
      items: [
        { id: "nila", label: "Bot answers", icon: Bot, ...c(8) },
        { id: "reviews", label: "Reviews", icon: Star, ...c(10) },
        { id: "sponsor", label: "Sponsored ads", icon: Megaphone, ...c(9) },
        { id: "site-pages", label: "Site pages", icon: FileText },
        { id: "incidents", label: "Error reports", icon: Activity },
      ],
    },
  ];
  return (
    <Suspense fallback={null}>
      <Shell surface="support" base="/support" section={section} groups={groups} need={["support"]} roleLabel="Support Admin" cmdk>
        {S ? <S key={section} /> : <Page title="Not found"><Empty title="This section doesn't exist" action={<Button asChild><Go href="/support/inbox">Back to the inbox</Go></Button>} /></Page>}
      </Shell>
    </Suspense>
  );
}
