import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/support-sla/page";

export const Route = createFileRoute("/support-sla")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/support-sla'),
      { title: "Service Levels & Timelines | AARVETHU" },
      { name: "description", content: "The timelines AARVETHU works to for college review, support response, refunds and appeals." },
      { property: "og:title", content: "Service Levels & Timelines | AARVETHU" },
      { property: "og:description", content: "The timelines AARVETHU works to for college review, support response, refunds and appeals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/support-sla" },
    ],
    links: [{ rel: "canonical", href: "/support-sla" }],
  }),
  component: Page,
});
