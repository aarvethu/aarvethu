import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/compare/page";

export const Route = createFileRoute("/compare")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/compare'),
      { title: "Compare Colleges | Fees, Seats & Placements | AARVETHU" },
      { name: "description", content: "Sign in to compare colleges side by side on AARVETHU. Review course fees, available seats, placements and college scores before applying." },
      { property: "og:title", content: "Compare Colleges | Fees, Seats & Placements | AARVETHU" },
      { property: "og:description", content: "Sign in to compare colleges side by side on AARVETHU. Review course fees, available seats, placements and college scores before applying." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/compare" },
    ],
    links: [{ rel: "canonical", href: "/compare" }],
  }),
  component: Page,
});
