import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/fees/page";

export const Route = createFileRoute("/fees")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/fees'),
      { title: "Fee & Charges Schedule | AARVETHU" },
      { name: "description", content: "What you pay on AARVETHU and who you pay it to: college fee vs platform fee, when AARVETHU Credits apply, and the refund window for each fee." },
      { property: "og:title", content: "Fee & Charges Schedule | AARVETHU" },
      { property: "og:description", content: "What you pay on AARVETHU and who you pay it to: college fee vs platform fee, when AARVETHU Credits apply, and the refund window for each fee." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/fees" },
    ],
    links: [{ rel: "canonical", href: "/fees" }],
  }),
  component: Page,
});
