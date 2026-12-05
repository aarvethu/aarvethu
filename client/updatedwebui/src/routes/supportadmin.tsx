import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/supportadmin/page";

export const Route = createFileRoute("/supportadmin")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/supportadmin'),
      { title: "Support | AARVETHU" },
      { name: "description", content: "Support workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Support | AARVETHU" },
      { property: "og:description", content: "Support workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/supportadmin" },
    ],
    links: [{ rel: "canonical", href: "/supportadmin" }],
  }),
  component: Page,
});
