"use client";
import { Suspense, type ComponentType } from "react";
import { Building2, ClipboardCheck, GraduationCap, HandCoins, Handshake, ListTodo, Megaphone, ShieldCheck, Sun, UserRound, Users, Wallet } from "lucide-react";
import { Shell, type NavGroup } from "@/kit/shell";
import { Empty, Go, Page, useNow } from "@/kit/ui";
import { Button } from "@/components/ui/button";
import { useDb, useSession } from "@/services";
import { GuideColleges, GuideCrm, GuideEarnings, GuideExternal, GuideHome, GuideLeads, GuideOffers, GuideProfile, GuideTasks, GuideVerification, GuideWallet } from "@/screens/guide";

const SECTIONS: Record<string, ComponentType> = {
  home: GuideHome,
  verification: GuideVerification,
  leads: GuideLeads,
  crm: GuideCrm,
  tasks: GuideTasks,
  wallet: GuideWallet,
  earnings: GuideEarnings,
  offers: GuideOffers,
  colleges: GuideColleges,
  external: GuideExternal,
  profile: GuideProfile,
};

export function GuidePortal({ section }: { section: string }) {
  const db = useDb();
  const s = useSession();
  const now = useNow(60_000);
  const S = SECTIONS[section];
  const g = db.guides.find((x) => x.id === s.guideId);
  const fu =
    db.guidance.filter((x) => x.guideId === s.guideId && x.status === "active" && x.followUpAt && x.followUpAt < now + 86_400_000).length +
    db.leads.filter((l) => l.ownerId === s.guideId && l.ownerKind === "guide" && l.status === "acquired").length;
  const groups: NavGroup[] = [
    {
      items: [
        { id: "home", label: "Today", icon: Sun },
        { id: "tasks", label: "Tasks", icon: ListTodo, count: fu, alert: true },
        { id: "leads", label: "Leads", icon: Megaphone, count: db.leads.filter((l) => l.status === "open" && l.consent).length },
        { id: "crm", label: "Students", icon: Users, count: db.guidance.filter((x) => x.guideId === s.guideId && x.status === "requested").length },
      ],
    },
    {
      label: "Money",
      items: [
        { id: "wallet", label: "Wallet (credits)", icon: Wallet },
        { id: "earnings", label: "Earnings and invoices", icon: HandCoins },
      ],
    },
    {
      label: "Colleges",
      items: [
        { id: "colleges", label: "My colleges", icon: Building2 },
        { id: "offers", label: "Offers", icon: Handshake },
        { id: "external", label: "Direct admissions", icon: GraduationCap },
      ],
    },
    {
      label: "Account",
      items: [
        { id: "verification", label: "Verification", icon: g?.status === "verified" ? ShieldCheck : ClipboardCheck, ...(g && g.status !== "verified" ? { count: 1, alert: true } : {}) },
        { id: "profile", label: "Profile and referrals", icon: UserRound },
      ],
    },
  ];
  return (
    <Suspense fallback={null}>
      <Shell surface="guide" base="/guide" section={section} groups={groups} need={["guide"]} roleLabel="Student Guide" bottom={["home", "tasks", "leads", "crm"]}>
        {S ? <S key={section} /> : <Page title="Not found"><Empty title="This page doesn't exist" action={<Button asChild><Go href="/guide/home">Back to today</Go></Button>} /></Page>}
      </Shell>
    </Suspense>
  );
}
