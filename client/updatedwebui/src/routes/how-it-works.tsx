import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/how-it-works/page";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/how-it-works'),
      { title: "How College Admissions Work on AARVETHU | Six Steps" },
      { name: "description", content: "Explore the AARVETHU college admissions journey: discover colleges, compare fees and placements, verify seat information, apply, track and enrol." },
      { property: "og:title", content: "How College Admissions Work on AARVETHU | Six Steps" },
      { property: "og:description", content: "Explore the AARVETHU college admissions journey: discover colleges, compare fees and placements, verify seat information, apply, track and enrol." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/how-it-works" },
    ],
    links: [{ rel: "canonical", href: "/how-it-works" }],
  }),
  component: Page,
});
