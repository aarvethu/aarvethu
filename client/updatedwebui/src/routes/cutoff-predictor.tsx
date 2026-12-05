import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/cutoff-predictor/page";

export const Route = createFileRoute("/cutoff-predictor")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/cutoff-predictor'),
      { title: "College Cutoff Checker | Entrance Scores | AARVETHU" },
      { name: "description", content: "Sign in to check your entrance score against available college cutoff information on AARVETHU. Estimates do not guarantee admission." },
      { property: "og:title", content: "College Cutoff Checker | Entrance Scores | AARVETHU" },
      { property: "og:description", content: "Sign in to check your entrance score against available college cutoff information on AARVETHU. Estimates do not guarantee admission." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/cutoff-predictor" },
    ],
    links: [{ rel: "canonical", href: "/cutoff-predictor" }],
  }),
  component: Page,
});
