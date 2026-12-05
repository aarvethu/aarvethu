import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/verify-mobile/page";

export const Route = createFileRoute("/verify-mobile")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/verify-mobile'),
      { title: "Verify Your Mobile Number | AARVETHU" },
      { name: "description", content: "Verify your mobile number to complete your AARVETHU account setup." },
      { property: "og:title", content: "Verify Your Mobile Number | AARVETHU" },
      { property: "og:description", content: "Verify your mobile number to complete your AARVETHU account setup." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/verify-mobile" },
    ],
    links: [{ rel: "canonical", href: "/verify-mobile" }],
  }),
  component: Page,
});
