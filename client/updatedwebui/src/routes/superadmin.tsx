import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/superadmin/page";

export const Route = createFileRoute("/superadmin")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/superadmin'),
      { title: "Super Admin | AARVETHU" },
      { name: "description", content: "Super Admin workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Super Admin | AARVETHU" },
      { property: "og:description", content: "Super Admin workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/superadmin" },
    ],
    links: [{ rel: "canonical", href: "/superadmin" }],
  }),
  component: Page,
});
