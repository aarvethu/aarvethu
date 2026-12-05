import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/partner/founding100/page";

export const Route = createFileRoute("/partner/founding100")({
  head: () => ({
    meta: [
      ...accountSearchMeta("/partner/founding100"),
      { title: "Founding 100+ Partners | AARVETHU" },
      {
        name: "description",
        content:
          "Explore AARVETHU’s Founding 100+ campaign. Register a college-partner account, prepare your profile and understand how founding placement is confirmed.",
      },
      { property: "og:title", content: "Founding 100+ Partners | AARVETHU" },
      {
        property: "og:description",
        content:
          "Explore AARVETHU’s Founding 100+ campaign. Register a college-partner account, prepare your profile and understand how founding placement is confirmed.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/partner/founding100" },
    ],
    links: [{ rel: "canonical", href: "/partner/founding100" }],
  }),
  component: Page,
});
