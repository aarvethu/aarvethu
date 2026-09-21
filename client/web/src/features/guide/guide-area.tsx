// Student Guide console, Consultant Platform master plan Phase 1.
// The shared RoleShell owns navigation; this area validates ?tab= and renders
// honest empty states until each real CRM read/mutation ships in later phases.
"use client";

import { LuminaPageShell } from "@/components/ui/student-page-shell";
import { useRoleGate } from "@/components/need-login";
import { useTabParam } from "@/lib/use-tab-param";

const TABS = ["dashboard", "leads", "wallet", "requests", "crm", "profile"] as const;

import { DashboardTab } from "./tabs/dashboard";
import { LeadsTab } from "./tabs/leads";
import { WalletTab } from "./tabs/wallet";
import { RequestsTab } from "./tabs/requests";
import { CRMTab } from "./tabs/crm";
import { ProfileTab } from "./tabs/profile";

export function GuideArea() {
  const gate = useRoleGate("guide");
  const { active: tab } = useTabParam(TABS, "dashboard");

  if (!gate.ready) return gate.gateNode;

  const content = {
    dashboard: <DashboardTab />,
    leads: <LeadsTab />,
    wallet: <WalletTab />,
    requests: <RequestsTab />,
    crm: <CRMTab />,
    profile: <ProfileTab />,
  }[tab];

  return (
    <LuminaPageShell className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-lumina-foreground">
          Student Guide
        </h1>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Welcome, {gate.user?.name}. Help students move from college interest
          to an application ready for payment.
        </p>
      </div>
      {content}
    </LuminaPageShell>
  );
}
