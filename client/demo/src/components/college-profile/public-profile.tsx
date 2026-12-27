import type { ReactNode } from "react";
import type { CollegeDetail } from "@/hooks/use-college-detail";
import { EdContainer, EdButton, EdDefinitions } from "@/components/editorial/kit";
import { I } from "@/components/ui/icons";
import { ProfileTabs, PROFILE_TABS } from "./profile-tabs";
import { StudentGuidesTab } from "./student-guides-tab";
import { courseLabel } from "./profile-tab-content";
import { ProfileGallery } from "./profile-gallery";
import { CAMPUS_TOUR_TAB, CampusTourButton, CampusTourSection, hasCampusTour } from "./campus-tour";
import {
  AdmissionsTab,
  CampusTab,
  PlacementsTab,
  ReviewsTab,
  ScholarshipsTab,
} from "./profile-tab-content";

const money = (value?: number) =>
  typeof value === "number" ? `₹${value.toLocaleString("en-IN")}` : "Not published";

export function PublicCollegeProfile({
  college,
  active,
  onTab,
  saved,
  comparing,
  onSave,
  onCompare,
  onApply,
  onSupport,
  breadcrumb,
  signedIn = false,
}: {
  college: CollegeDetail;
  active: string;
  onTab: (tab: string) => void;
  saved: boolean;
  comparing: boolean;
  onSave: () => void;
  onCompare: () => void;
  onApply: () => void;
  onSupport: () => void;
  breadcrumb: ReactNode;
  signedIn?: boolean;
}) {
  const cover = college.image_url || college.photos?.[0]?.url;
  const courses = college.courses || [];
  const facts = [
    { title: "Institution type", description: college.institution_type || "Not published" },
    { title: "Ownership", description: college.ownership || "Not published" },
    {
      title: "Established",
      description: college.established_year ? String(college.established_year) : "Not published",
    },
    {
      title: "Location",
      description: [college.city, college.state].filter(Boolean).join(", ") || "Not published",
    },
  ];
  const courseRows = (
    <div className="border-t border-ed-line">
      {courses.length ? (
        courses.map((course) => (
          <article key={course.id} className="border-b border-ed-line py-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                {/* Derived identity (migration 086): "B.Tech CSE" comes from the
                    platform-owned definition, so a college can no longer type a
                    course name that disagrees with the one it was filtered on.
                    The second line is the branch + study mode. */}
                <h3 className="font-display text-xl font-semibold">
                  {courseLabel(course)}
                </h3>
                <p className="mt-1 text-sm text-ed-body">
                  {[course.branch, course.study_mode]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <span
                className={`text-xs font-semibold ${course.admission_open ? "text-ed-mint-ink" : "text-ed-body"}`}
              >
                {course.admission_open ? "Admission open" : "Closed"}
              </span>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-5 md:grid-cols-4">
              {[
                ["Duration", course.duration || "Not published"],
                ["Seats", String(course.seats_total)],
                ["Entrance exam", course.exam || "Not published"],
                ["Tuition", money(course.fees?.tuition)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-ed-muted">{label}</dt>
                  <dd className="mt-1 text-sm font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-ed-body">
              Eligibility: {course.eligibility || "Not published"}
            </p>
            {course.seat_status && (
              <p className="mt-2 text-xs text-ed-blue">Seat verification: {course.seat_status}</p>
            )}
          </article>
        ))
      ) : (
        <p className="py-8 text-sm text-ed-body">No courses published yet.</p>
      )}
    </div>
  );
  return (
    <div className="public-content public-profile bg-ed-cream text-ed-ink">
      <EdContainer>
        {breadcrumb}
        <header className="border-b border-ed-line pb-8">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
            {college.partner_status === "verified" ? (
              <span className="inline-flex items-center gap-2 text-ed-mint-ink">
                <I.ShieldCheck size={18} />
                Verified partner
              </span>
            ) : college.listing_type === "information_listing" ? (
              <span className="inline-flex items-center gap-2 text-ed-body">
                AARVETHU Information Listing
              </span>
            ) : null}
            {college.sponsored && <span className="text-ed-orange-ink">Sponsored</span>}
            <span className="text-ed-body">
              {[college.city, college.state].filter(Boolean).join(", ")}
            </span>
          </div>
          <div className="mt-4 flex items-center gap-5">
            {college.logo_url && (
              <img
                src={college.logo_url}
                alt={`${college.name} logo`}
                width={72}
                height={72}
                className="h-16 w-16 shrink-0 object-contain"
              />
            )}
            <h1 className="max-w-5xl font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
              {college.name}
            </h1>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-5">
            <p className="text-sm text-ed-body">
              {college.institution_type} · {college.reviews_count} reviews · AARVETHU Score{" "}
              <span className="font-semibold text-ed-blue">{college.score}/100</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <EdButton variant="secondary" onClick={onSave}>
                <I.Bookmark size={16} />
                {saved ? "Saved" : "Save"}
              </EdButton>
              <EdButton variant="secondary" onClick={onCompare}>
                <I.Columns size={16} />
                {comparing ? "Comparing" : "Compare"}
              </EdButton>
              <EdButton onClick={college.listing_type === 'information_listing' ? onSupport : onApply}>
                {college.listing_type === 'information_listing' ? 'Get Free Guidance' : 'Apply now'}{' '}
                <I.ArrowR size={16} />
              </EdButton>
            </div>
          </div>
          {cover ? (
            <div className="relative mt-7">
              <img
                src={cover}
                alt={`${college.name} campus`}
                width={1440}
                height={560}
                fetchPriority="high"
                className="max-h-[440px] w-full object-cover aspect-[16/7]"
              />
              <div className="absolute bottom-4 right-4 flex gap-2">
                <CampusTourButton college={college} onOpen={() => onTab(CAMPUS_TOUR_TAB)} />
                <EdButton variant="secondary" onClick={() => onTab("gallery")}>
                  <I.Camera size={16} />
                  Gallery
                </EdButton>
              </div>
            </div>
          ) : (
            <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-ed-line py-5">
              <p className="text-sm text-ed-muted">Campus photographs have not been published.</p>
              <CampusTourButton college={college} onOpen={() => onTab(CAMPUS_TOUR_TAB)} />
            </div>
          )}
        </header>
        <div className="pt-5">
          <ProfileTabs
            active={active}
            onChange={onTab}
            tabs={(hasCampusTour(college) ? PROFILE_TABS : PROFILE_TABS.filter((tab) => tab !== CAMPUS_TOUR_TAB)).filter((tab) => signedIn || tab !== "guides")}
          />
        </div>
        <div className="grid items-start gap-10 pb-14 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-14">
          <main role="tabpanel" className="min-w-0">
            {active === "overview" && (
              <>
                <h2 className="font-display text-3xl font-bold">About the college</h2>
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-ed-body">
                  {college.description || "The college has not published a description yet."}
                </p>
                <div className="mt-6">
                  <EdDefinitions items={facts} />
                </div>
                <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-bold">Published courses</h2>
                  <EdButton variant="ghost" onClick={() => onTab("courses")} className="px-0">
                    All courses <I.ArrowR size={16} />
                  </EdButton>
                </div>
                {courseRows}
              </>
            )}
            {active === "courses" && (
              <>
                <h2 className="mb-6 font-display text-3xl font-bold">Courses</h2>
                {courseRows}
              </>
            )}
            {active === "fees" && (
              <>
                <h2 className="mb-6 font-display text-3xl font-bold">Published fees</h2>
                {courses.length ? (
                  courses.map((course) => (
                    <section key={course.id} className="border-t border-ed-line py-6">
                      <h3 className="font-display text-xl font-semibold">{courseLabel(course)}</h3>
                      <EdDefinitions
                        items={[
                          { title: "Tuition", description: money(course.fees?.tuition) },
                          { title: "Admission", description: money(course.fees?.admission) },
                          { title: "Examination", description: money(course.fees?.exam) },
                          { title: "Total", description: money(course.fees?.total) },
                        ]}
                      />
                    </section>
                  ))
                ) : (
                  <p className="text-sm text-ed-body">Fee details have not been published.</p>
                )}
              </>
            )}
            {active === "admissions" && <AdmissionsTab college={college} />}
            {active === "placements" && <PlacementsTab college={college} />}
            {active === "campus" && <CampusTab college={college} />}
            {active === CAMPUS_TOUR_TAB && <CampusTourSection college={college} />}
            {active === "reviews" && <ReviewsTab college={college} />}
            {active === "scholarships" && <ScholarshipsTab college={college} />}
            {active === "gallery" && <ProfileGallery photos={college.photos || []} />}
            {active === "guides" && signedIn && <StudentGuidesTab collegeID={college.id} />}
          </main>
          <aside className="border-t border-ed-line pt-5 lg:sticky lg:top-28">
            <p className="text-xs font-semibold uppercase text-ed-blue">College at a glance</p>
            <EdDefinitions
              items={[
                { title: "Courses", description: String(courses.length) },
                { title: "Starting tuition", description: money(college.min_tuition) },
                {
                  title: "Rating",
                  description: `${college.rating} · ${college.reviews_count} reviews`,
                },
                { title: "AARVETHU Score", description: `${college.score}/100` },
              ]}
            />
            <p className="mt-5 text-xs leading-relaxed text-ed-body">
              Fees, seats and outcomes are college-published information, not admission guarantees.
            </p>
            <EdButton variant="ghost" onClick={onSupport} className="mt-4 px-0">
              <I.Chat size={16} />
              Ask a Guide
            </EdButton>
          </aside>
        </div>
      </EdContainer>
    </div>
  );
}
