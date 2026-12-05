import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/guide-register/page";

export const Route = createFileRoute("/guide-register")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/guide-register'),
      { title: "Register as an Admissions Guide | AARVETHU" },
      { name: "description", content: "Create an AARVETHU Guide account to help students navigate college choices and admissions questions." },
      { property: "og:title", content: "Register as an Admissions Guide | AARVETHU" },
      { property: "og:description", content: "Create an AARVETHU Guide account to help students navigate college choices and admissions questions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/guide-register" },
    ],
    links: [{ rel: "canonical", href: "/guide-register" }],
  }),
  component: Page,
});
