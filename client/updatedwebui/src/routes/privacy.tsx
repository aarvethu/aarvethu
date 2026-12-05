import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/privacy/page";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/privacy'),
      { title: "Privacy Notice | AARVETHU" },
      { name: "description", content: "What personal data AARVETHU collects, why, who we share it with, how long we keep it, and your rights under the Digital Personal Data Protection Act, 2023." },
      { property: "og:title", content: "Privacy Notice | AARVETHU" },
      { property: "og:description", content: "What personal data AARVETHU collects, why, who we share it with, how long we keep it, and your rights under the Digital Personal Data Protection Act, 2023." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/privacy" },
    ],
    links: [{ rel: "canonical", href: "/privacy" }],
  }),
  component: Page,
});
