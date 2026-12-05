import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/saved-colleges/page";

export const Route = createFileRoute("/saved-colleges")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/saved-colleges'),
      { title: "Saved Colleges | AARVETHU" },
      { name: "description", content: "Saved Colleges workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Saved Colleges | AARVETHU" },
      { property: "og:description", content: "Saved Colleges workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/saved-colleges" },
    ],
    links: [{ rel: "canonical", href: "/saved-colleges" }],
  }),
  component: Page,
});
