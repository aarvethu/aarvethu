import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/college/dashboard/page";

export const Route = createFileRoute("/college/dashboard")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/college/dashboard'),
      { title: "College Dashboard | AARVETHU" },
      { name: "description", content: "College Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "College Dashboard | AARVETHU" },
      { property: "og:description", content: "College Dashboard workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/college/dashboard" },
    ],
    links: [{ rel: "canonical", href: "/college/dashboard" }],
  }),
  component: Page,
});
