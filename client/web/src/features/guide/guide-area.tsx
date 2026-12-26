// Student Guide console, Consultant Platform master plan Phase 1.
// The shared RoleShell owns navigation; this area validates ?tab= and renders
// honest empty states until each real CRM read/mutation ships in later phases.
"use client";

import { LuminaPageShell } from "@/components/ui/student-page-shell";
import { FlowGuide } from "@/components/flow-guide";
import { useRoleGate } from "@/components/need-login";
import { useTabParam } from "@/lib/use-tab-param";

const TABS = [
  "dashboard",
  "leads",
  "offers",
  "my-colleges",
  "wallet",
  "crm",
  "assist",
  "verification",
  "profile",
  "referrals",
  "invoices",
  "external-admissions",
  "sla",
] as const;

import { DashboardTab } from "./tabs/dashboard";
import { LeadsTab } from "./tabs/leads";
import { OffersTab } from "./tabs/offers";
import { MyCollegesTab } from "./tabs/my-colleges";
import { WalletTab } from "./tabs/wallet";
import { CRMTab } from "./tabs/crm";
import { AssistTab } from "./tabs/assist";
import { VerificationTab } from "./tabs/verification";
import { GuideLeadOpsSection, ReplaceEvidenceCard } from "./wave3-guide-ops";
import { ProfileTab } from "./tabs/profile";
import { GuideSlaTasksPanel } from "./wave5-sla-tasks";
import { ReferralsTab, InvoicesTab, ExternalAdmissionsTab } from "./tabs/connect";

export function GuideArea() {
  const gate = useRoleGate("guide");
  const { active: tab } = useTabParam(TABS, "dashboard");

  if (!gate.ready) return gate.gateNode;

  const content = {
    dashboard: <DashboardTab />,
    leads: (<><LeadsTab /><GuideLeadOpsSection /></>),
    offers: <OffersTab />,
    "my-colleges": <MyCollegesTab />,
    wallet: <WalletTab />,
    crm: <CRMTab />,
    assist: <AssistTab />,
    verification: (<><VerificationTab /><ReplaceEvidenceCard /></>),
    profile: <ProfileTab />,
    referrals: <ReferralsTab />,
    invoices: <InvoicesTab />,
    "external-admissions": <ExternalAdmissionsTab />,
    sla: <GuideSlaTasksPanel />,
  }[tab];

  return (
    <LuminaPageShell className="space-y-5">
      <div>
        <h1 className="type-h1 text-lumina-foreground">
          Student Guide
        </h1>
        <p className="mt-2 text-sm text-lumina-muted-foreground">
          Welcome, {gate.user?.name}. Help students move from college interest
          to an application ready for payment.
        </p>
      </div>
      <FlowGuide scene="guide" />
      {content}
    </LuminaPageShell>
  );
}
