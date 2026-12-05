import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/dashboard/page";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/dashboard'),
      { title: "Dashboard | AARVETHU" },
      { name: "description", content: "Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Dashboard | AARVETHU" },
      { property: "og:description", content: "Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/dashboard" },
    ],
    links: [{ rel: "canonical", href: "/dashboard" }],
  }),
  component: Page,
});
