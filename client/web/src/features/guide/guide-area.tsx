// Student Guide console, Consultant Platform master plan Phase 1.
// The shared RoleShell owns navigation; this area validates ?tab= and renders
// honest empty states until each real CRM read/mutation ships in later phases.
"use client";

import { LuminaPageShell } from "@/components/ui/student-page-shell";
import { useRoleGate } from "@/components/need-login";
import { useTabParam } from "@/lib/use-tab-param";

const TABS = ["dashboard", "leads", "wallet", "crm", "verification", "profile"] as const;

import { DashboardTab } from "./tabs/dashboard";
import { LeadsTab } from "./tabs/leads";
import { WalletTab } from "./tabs/wallet";
import { CRMTab } from "./tabs/crm";
import { VerificationTab } from "./tabs/verification";
import { ProfileTab } from "./tabs/profile";

export function GuideArea() {
  const gate = useRoleGate("guide");
  const { active: tab } = useTabParam(TABS, "dashboard");

  if (!gate.ready) return gate.gateNode;

  const content = {
    dashboard: <DashboardTab />,
    leads: <LeadsTab />,
    wallet: <WalletTab />,
    crm: <CRMTab />,
    verification: <VerificationTab />,
    profile: <ProfileTab />,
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
      {content}
    </LuminaPageShell>
  );
}
