import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/terms/page";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/terms'),
      { title: "Terms of Use | AARVETHU" },
      { name: "description", content: "Read the terms governing use of AARVETHU, including student accounts, college applications, platform services and responsibilities." },
      { property: "og:title", content: "Terms of Use | AARVETHU" },
      { property: "og:description", content: "Read the terms governing use of AARVETHU, including student accounts, college applications, platform services and responsibilities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/terms" },
    ],
    links: [{ rel: "canonical", href: "/terms" }],
  }),
  component: Page,
});
