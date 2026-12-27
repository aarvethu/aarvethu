import type { Metadata } from "next";
import { StudentPortal } from "@/screens/portal-student";

export const metadata: Metadata = {
  title: "My dashboard — Aarvethu",
  description: "Your applications, guidance, documents and admission on Aarvethu.",
  robots: { index: false },
};

export default async function StudentSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return <StudentPortal section={section} />;
}
