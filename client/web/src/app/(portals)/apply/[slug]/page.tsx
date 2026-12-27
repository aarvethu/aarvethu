import type { Metadata } from "next";
import { Suspense } from "react";
import { ApplyScreen } from "@/screens/apply";

export const metadata: Metadata = {
  title: "Apply — Aarvethu",
  description: "Apply to a verified partner college on Aarvethu in five short steps.",
  robots: { index: false },
};

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <Suspense fallback={null}>
      <ApplyScreen slug={slug} />
    </Suspense>
  );
}
