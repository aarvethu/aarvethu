import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/refund-policy/page";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/refund-policy'),
      { title: "Application Fees & Refund Policy | AARVETHU" },
      { name: "description", content: "Read AARVETHU’s published refund policy for platform payments and college fees, including eligibility, requests and applicable timelines." },
      { property: "og:title", content: "Application Fees & Refund Policy | AARVETHU" },
      { property: "og:description", content: "Read AARVETHU’s published refund policy for platform payments and college fees, including eligibility, requests and applicable timelines." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/refund-policy" },
    ],
    links: [{ rel: "canonical", href: "/refund-policy" }],
  }),
  component: Page,
});
