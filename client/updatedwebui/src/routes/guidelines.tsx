import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/guidelines/page";

export const Route = createFileRoute("/guidelines")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/guidelines'),
      { title: "Student Guidelines | College Applications | AARVETHU" },
      { name: "description", content: "Read AARVETHU student guidelines for college discovery, applications, payments and responsible use of the admissions platform." },
      { property: "og:title", content: "Student Guidelines | College Applications | AARVETHU" },
      { property: "og:description", content: "Read AARVETHU student guidelines for college discovery, applications, payments and responsible use of the admissions platform." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/guidelines" },
    ],
    links: [{ rel: "canonical", href: "/guidelines" }],
  }),
  component: Page,
});
