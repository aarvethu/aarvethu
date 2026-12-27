import type { Metadata } from "next";
import { SupportPortal } from "@/screens/portal-support";

export const metadata: Metadata = {
  title: "Support Admin — Aarvethu",
  description: "Aarvethu support workspace: queues, document review and first-step decisions.",
  robots: { index: false },
};

export default async function SupportSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return <SupportPortal section={section} />;
}
