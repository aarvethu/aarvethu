import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/applications/page";

export const Route = createFileRoute("/applications")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/applications'),
      { title: "Applications | AARVETHU" },
      { name: "description", content: "Applications workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Applications | AARVETHU" },
      { property: "og:description", content: "Applications workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/applications" },
    ],
    links: [{ rel: "canonical", href: "/applications" }],
  }),
  component: Page,
});
