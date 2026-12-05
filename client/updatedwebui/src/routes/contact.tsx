import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/contact/page";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/contact'),
      { title: "Contact & Grievances | AARVETHU" },
      { name: "description", content: "Reach AARVETHU support, the Grievance Officer and the registered office." },
      { property: "og:title", content: "Contact & Grievances | AARVETHU" },
      { property: "og:description", content: "Reach AARVETHU support, the Grievance Officer and the registered office." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/contact" },
    ],
    links: [{ rel: "canonical", href: "/contact" }],
  }),
  component: Page,
});
