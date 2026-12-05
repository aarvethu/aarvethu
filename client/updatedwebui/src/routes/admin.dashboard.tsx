import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/admin/dashboard/page";

export const Route = createFileRoute("/admin/dashboard")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/admin/dashboard'),
      { title: "Admin Dashboard | AARVETHU" },
      { name: "description", content: "Admin Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Admin Dashboard | AARVETHU" },
      { property: "og:description", content: "Admin Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/admin/dashboard" },
    ],
    links: [{ rel: "canonical", href: "/admin/dashboard" }],
  }),
  component: Page,
});
