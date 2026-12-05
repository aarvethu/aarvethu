import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/about/page";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/about'),
      { title: "About AARVETHU | Transparent College Admissions in India" },
      { name: "description", content: "Learn how AARVETHU connects students and colleges through verified profiles, college comparison, labelled sponsorships and transparent admissions." },
      { property: "og:title", content: "About AARVETHU | Transparent College Admissions in India" },
      { property: "og:description", content: "Learn how AARVETHU connects students and colleges through verified profiles, college comparison, labelled sponsorships and transparent admissions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/about" },
    ],
    links: [{ rel: "canonical", href: "/about" }],
  }),
  component: Page,
});
