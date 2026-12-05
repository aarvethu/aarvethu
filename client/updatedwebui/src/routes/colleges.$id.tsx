import { accountSearchMeta } from "@/lib/search-policy";
import { createFileRoute } from "@tanstack/react-router";
import CollegeProfilePage from "@/views/colleges/[id]/college-profile-client";

export const Route = createFileRoute("/colleges/$id")({
  head: ({ params }) => ({
    meta: [
      ...accountSearchMeta('/colleges/$id'),
      { title: "College profile | Courses, Fees & Admissions | AARVETHU" },
      { name: "description", content: "Courses, fees, admissions, placements and campus details for this college on AARVETHU." },
      { property: "og:title", content: "College profile | Courses, Fees & Admissions | AARVETHU" },
      { property: "og:description", content: "Courses, fees, admissions, placements and campus details for this college on AARVETHU." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: `/colleges/${encodeURIComponent(params.id)}` },
    ],
    links: [{ rel: "canonical", href: `/colleges/${encodeURIComponent(params.id)}` }],
  }),
  component: CollegeRoute,
});

function CollegeRoute() {
  const { id } = Route.useParams();
  return <CollegeProfilePage params={{ id }} />;
}
