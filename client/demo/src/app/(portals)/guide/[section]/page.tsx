import type { Metadata } from "next";
import { GuidePortal } from "@/screens/portal-guide";

export const metadata: Metadata = {
  title: "Guide workspace — Aarvethu",
  description: "Leads, students, wallet and earnings for Aarvethu student guides.",
  robots: { index: false },
};

export default async function GuideSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return <GuidePortal section={section} />;
}
