import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/guides/page";

export const Route = createFileRoute("/guides")({
  head: () => ({
    meta: [
      ...accountSearchMeta("/guides"),
      { title: "College Admission Guidance | Talk to a Guide | AARVETHU" },
      {
        name: "description",
        content:
          "Discuss college choices, scores, budgets and admissions with an AARVETHU Guide. Review the public enquiry process, contact privacy and signed-in guidance credits.",
      },
      { property: "og:title", content: "College Admission Guidance | Talk to a Guide | AARVETHU" },
      {
        property: "og:description",
        content:
          "Discuss college choices, scores, budgets and admissions with an AARVETHU Guide. Review the public enquiry process, contact privacy and signed-in guidance credits.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/guides" },
    ],
    links: [{ rel: "canonical", href: "/guides" }],
  }),
  component: Page,
});
