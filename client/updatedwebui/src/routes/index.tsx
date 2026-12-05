import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import LandingView from "@/views/landing-view";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      ...accountSearchMeta('/'),
      { title: "AARVETHU | College Admissions & College Comparison India" },
      { name: "description", content: "Discover verified colleges across India with AARVETHU. Compare courses, fees, seats and placements, then follow a guided college application journey." },
      { property: "og:title", content: "AARVETHU | College Admissions & College Comparison India" },
      { property: "og:description", content: "Discover verified colleges across India with AARVETHU. Compare courses, fees, seats and placements, then follow a guided college application journey." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: () => <LandingView />,
});
