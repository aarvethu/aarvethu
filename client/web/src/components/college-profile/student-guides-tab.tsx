"use client";
// Public "Student Guides" tab: the approved fee concessions this college has
// accepted (V4.0 §08/§09). Reads GET /api/guide-offers?college_id=…, which is a
// public read; no guide contact or remuneration is ever shown here.
import { useQuery } from "@tanstack/react-query";
import { EmptyState } from "@/components/ui";
import { StudentBadge } from "@/components/ui/student-feedback";
import { I } from "@/components/ui/icons";
import { api } from "@/lib/api-client";

type PublicGuideOffer = {
  id: string;
  guide_id: string;
  guide_name: string;
  guide_code?: string;
  rating_avg: number;
  rating_count: number;
  experience_years: number;
  specialties: string[];
  languages: string[];
  sponsored: boolean;
  course_label: string;
  department: string;
  official_fee: number;
  concession_amount: number;
  student_payable_fee: number;
  validity_to: string;
  terms: string;
};

const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

export function StudentGuidesTab({ collegeID }: { collegeID: string }) {
  const { data, isLoading } = useQuery<{ offers: PublicGuideOffer[] }>({
    queryKey: ["public-guide-offers", collegeID],
    queryFn: () => api(`/guide-offers?college_id=${encodeURIComponent(collegeID)}`),
  });

  if (isLoading)
    return <div className="h-48 animate-pulse rounded-[32px] bg-lumina-muted" />;

  const offers = data?.offers || [];
  if (!offers.length)
    return (
      <EmptyState
        title="No guide concessions yet"
        description="Student Guides publish approved fee concessions here. Check back later or request guidance from a guide."
        icon={<I.Users size={28} />}
      />
    );

  const baseline = {
    official: offers[0]?.official_fee ?? 0,
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-lumina-muted-foreground">
        Concessions below are approved by this college. The guide&apos;s own
        remuneration is settled separately between the guide and the college or
        family; AARVETHU is not a party to it.
      </p>
      <div className="overflow-x-auto rounded-2xl border border-lumina-border bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-lumina-muted/50 text-[11px] uppercase tracking-wide text-lumina-muted-foreground">
            <tr>
              <th className="px-4 py-3">Course</th>
              <th className="px-4 py-3">Guide</th>
              <th className="px-4 py-3">Rating</th>
              <th className="px-4 py-3">Official fee</th>
              <th className="px-4 py-3">You pay</th>
              <th className="px-4 py-3">Savings</th>
              <th className="px-4 py-3">Valid to</th>
              <th className="px-4 py-3">Guide</th>
            </tr>
          </thead>
          <tbody>
            {offers.map((o) => (
              <tr key={o.id} className="border-t border-lumina-border">
                <td className="px-4 py-3 font-medium">
                  {o.course_label}
                  {o.department ? (
                    <span className="block text-xs text-lumina-muted-foreground">
                      {o.department}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {o.guide_name}
                    {o.sponsored ? <StudentBadge variant="warning">Sponsored</StudentBadge> : null}
                  </span>
                  {o.guide_code ? (
                    <span className="block text-xs text-lumina-muted-foreground">
                      {o.guide_code}
                    </span>
                  ) : null}
                  {o.languages?.length ? (
                    <span className="block text-xs text-lumina-muted-foreground">
                      Speaks {o.languages.join(", ")}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  {o.rating_avg > 0 ? `${o.rating_avg.toFixed(1)} (${o.rating_count})` : "New"}
                  <span className="block text-xs text-lumina-muted-foreground">
                    {o.experience_years > 0 ? `${o.experience_years} yrs` : ""}
                    {o.specialties?.length ? ` · ${o.specialties.slice(0, 2).join(", ")}` : ""}
                  </span>
                </td>
                <td className="px-4 py-3">{money(o.official_fee)}</td>
                <td className="px-4 py-3 font-semibold">{money(o.student_payable_fee)}</td>
                <td className="px-4 py-3">
                  <StudentBadge variant="success">{/scholarship/i.test(o.terms ?? "") ? "Scholarship concession" : "Savings"}</StudentBadge>
                  <span className="mt-1 block font-semibold text-green-700">{money(o.concession_amount)}</span>
                  <span className="block text-xs text-lumina-muted-foreground">
                    {o.official_fee > 0
                      ? `${Math.round((o.concession_amount / o.official_fee) * 100)}% off ${money(o.official_fee)}`
                      : ""}
                  </span>
                </td>
                <td className="px-4 py-3">{o.validity_to}</td>
                <td className="px-4 py-3">
                  {o.guide_id ? (
                    <a
                      href={`/guides?collegeId=${encodeURIComponent(collegeID)}&guideId=${encodeURIComponent(o.guide_id)}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#FF6600] px-4 py-2 text-xs font-semibold text-ed-ink"
                    >
                      Choose this guide
                    </a>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rounded-2xl border border-lumina-border bg-white p-4 text-sm">
        <p className="font-semibold">Without a guide</p>
        <p className="text-lumina-muted-foreground">
          Applying directly, you pay the official fee
          {baseline.official > 0 ? ` (${money(baseline.official)})` : ""} — the
          same courses, no concession.
        </p>
      </div>
      <a
        href="/guides"
        className="inline-flex items-center gap-2 rounded-xl bg-[#FF6600] px-5 py-3 text-sm font-semibold text-ed-ink"
      >
        Get Free Guidance
      </a>
    </div>
  );
}
