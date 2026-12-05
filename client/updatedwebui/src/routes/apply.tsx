import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/apply/page";

export const Route = createFileRoute("/apply")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/apply'),
      { title: "Apply | AARVETHU" },
      { name: "description", content: "Apply workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Apply | AARVETHU" },
      { property: "og:description", content: "Apply workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/apply" },
    ],
    links: [{ rel: "canonical", href: "/apply" }],
  }),
  component: Page,
});
