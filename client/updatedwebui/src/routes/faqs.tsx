import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import Page from "@/views/faqs/page";

export const Route = createFileRoute("/faqs")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/faqs'),
      { title: "College Admissions, Fees & Account FAQs | AARVETHU" },
      { name: "description", content: "Find answers about AARVETHU college verification, applications, accounts, admission fees, credits, refunds and student data." },
      { property: "og:title", content: "College Admissions, Fees & Account FAQs | AARVETHU" },
      { property: "og:description", content: "Find answers about AARVETHU college verification, applications, accounts, admission fees, credits, refunds and student data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/faqs" },
    ],
    links: [{ rel: "canonical", href: "/faqs" }],
  }),
  component: Page,
});
