import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/search/page";

export const Route = createFileRoute("/search")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/search'),
      { title: "Search Colleges in India | Courses, Fees & Seats | AARVETHU" },
      { name: "description", content: "Sign in to AARVETHU to search colleges by course and location, review verified profiles and explore fees, seats and placement information." },
      { property: "og:title", content: "Search Colleges in India | Courses, Fees & Seats | AARVETHU" },
      { property: "og:description", content: "Sign in to AARVETHU to search colleges by course and location, review verified profiles and explore fees, seats and placement information." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/search" },
    ],
    links: [{ rel: "canonical", href: "/search" }],
  }),
  component: Page,
});
