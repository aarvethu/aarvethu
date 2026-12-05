import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/guide/dashboard/page";

export const Route = createFileRoute("/guide/dashboard")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/guide/dashboard'),
      { title: "Guide Dashboard | AARVETHU" },
      { name: "description", content: "Guide Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Guide Dashboard | AARVETHU" },
      { property: "og:description", content: "Guide Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/guide/dashboard" },
    ],
    links: [{ rel: "canonical", href: "/guide/dashboard" }],
  }),
  component: Page,
});
