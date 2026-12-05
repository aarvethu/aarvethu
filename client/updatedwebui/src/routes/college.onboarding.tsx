import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/college/onboarding/page";

export const Route = createFileRoute("/college/onboarding")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/college/onboarding'),
      { title: "College Onboarding | AARVETHU" },
      { name: "description", content: "College Onboarding workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "College Onboarding | AARVETHU" },
      { property: "og:description", content: "College Onboarding workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/college/onboarding" },
    ],
    links: [{ rel: "canonical", href: "/college/onboarding" }],
  }),
  component: Page,
});
