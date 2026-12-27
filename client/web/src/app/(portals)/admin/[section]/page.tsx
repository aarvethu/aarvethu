import type { Metadata } from "next";
import { AdminPortal } from "@/screens/portal-admin";

export const metadata: Metadata = {
  title: "Super Admin — Aarvethu",
  description: "Aarvethu control plane for final decisions, configuration and audit.",
  robots: { index: false },
};

export default async function AdminSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return <AdminPortal section={section} />;
}
