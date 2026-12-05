import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/profile/page";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/profile'),
      { title: "Profile | AARVETHU" },
      { name: "description", content: "Profile workspace for your AARVETHU account and college admissions activity." },
      { property: "og:title", content: "Profile | AARVETHU" },
      { property: "og:description", content: "Profile workspace for your AARVETHU account and college admissions activity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/profile" },
    ],
    links: [{ rel: "canonical", href: "/profile" }],
  }),
  component: Page,
});
