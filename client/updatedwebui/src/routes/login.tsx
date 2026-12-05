import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/login/page";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/login'),
      { title: "Log in | AARVETHU" },
      { name: "description", content: "Log in to AARVETHU with Google (students) or an emailed one-time code (guide and college partner accounts)." },
      { property: "og:title", content: "Log in | AARVETHU" },
      { property: "og:description", content: "Log in to AARVETHU with Google (students) or an emailed one-time code (guide and college partner accounts)." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/login" },
    ],
    links: [{ rel: "canonical", href: "/login" }],
  }),
  component: Page,
});
