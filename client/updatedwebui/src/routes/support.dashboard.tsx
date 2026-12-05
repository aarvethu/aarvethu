import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/support/dashboard/page";

export const Route = createFileRoute("/support/dashboard")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/support/dashboard'),
      { title: "Support Dashboard | AARVETHU" },
      { name: "description", content: "Support Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Support Dashboard | AARVETHU" },
      { property: "og:description", content: "Support Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/support/dashboard" },
    ],
    links: [{ rel: "canonical", href: "/support/dashboard" }],
  }),
  component: Page,
});
