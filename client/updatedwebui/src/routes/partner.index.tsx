import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/partner/page";

export const Route = createFileRoute("/partner/")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/partner/'),
      { title: "College & Education Partnerships in India | AARVETHU" },
      { name: "description", content: "Partner with AARVETHU as a college, admissions guide, learning partner or career partner to support students through their college journey." },
      { property: "og:title", content: "College & Education Partnerships in India | AARVETHU" },
      { property: "og:description", content: "Partner with AARVETHU as a college, admissions guide, learning partner or career partner to support students through their college journey." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/partner" },
    ],
    links: [{ rel: "canonical", href: "/partner" }],
  }),
  component: Page,
});
