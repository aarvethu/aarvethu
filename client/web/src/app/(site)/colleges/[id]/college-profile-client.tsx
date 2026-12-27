'use client';
import { useRouter } from 'next/navigation';
import { Btn, EmptyState } from "@/components/ui";
import { I } from "@/components/ui/icons";
import { StudentSkeleton } from "@/components/ui/student-feedback";
import { LuminaPageShell } from "@/components/ui/student-page-shell";
import { ProfileBreadcrumb } from "@/components/college-profile/profile-breadcrumb";
import { ProfileHero } from "@/components/college-profile/profile-hero";
import { ProfileTabs, PROFILE_TABS } from "@/components/college-profile/profile-tabs";
import { StudentGuidesTab } from "@/components/college-profile/student-guides-tab";
import { ProfileOverview } from "@/components/college-profile/profile-overview";
import { ProfileSidebar } from "@/components/college-profile/profile-sidebar";
import { ProfileGallery } from "@/components/college-profile/profile-gallery";
import {
  AdmissionsTab,
  CampusTab,
  CoursesTab,
  FeesTab,
  PlacementsTab,
  ReviewsTab,
  ScholarshipsTab,
} from "@/components/college-profile/profile-tab-content";
import { useCollegeDetail, type CollegeDetail } from "@/hooks/use-college-detail";
import { useStudentProfile, useToggleCompare, useToggleSave } from "@/features/student/hooks";
import { ApiError } from "@/lib/api-client";
import { useTabParam } from "@/lib/use-tab-param";
import { useToast } from "@/lib/toast-context";
import { hasSessionCookie } from "@/lib/session-cookie";
import { useAuth } from "@/lib/auth-context";
import { PublicCollegeProfile } from "@/components/college-profile/public-profile";
import { CAMPUS_TOUR_TAB, CampusTourSection, hasCampusTour } from "@/components/college-profile/campus-tour";

export default function CollegeProfilePage({
  params,
  initialCollege,
}: {
  params: { id: string };
  initialCollege?: CollegeDetail;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { data: college, isLoading, error } = useCollegeDetail(params.id, initialCollege);
  const { active, setTab } = useTabParam(PROFILE_TABS, "overview");
  // Authenticated read: the college profile is a PUBLIC route (SEO), so gate on
  // the local session heuristic — an anonymous visitor must not fire
  // GET /student/profile → 401 → a redundant POST /auth/refresh (§3.4). Same
  // heuristic CollegePhotoCard and every student surface use.
  const { data: profile } = useStudentProfile(hasSessionCookie());
  const toggleSave = useToggleSave();
  const toggleCompare = useToggleCompare();
  const { notify } = useToast();

  if (isLoading)
    return (
      <LuminaPageShell maxWidth="page" dock={false}>
        <StudentSkeleton className="mb-4 h-6 w-3/4" />
        <StudentSkeleton className="mb-5 h-[360px] w-full rounded-[32px]" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <StudentSkeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <StudentSkeleton className="h-[520px] w-full rounded-[32px]" />
          <StudentSkeleton className="h-[440px] w-full rounded-[32px]" />
        </div>
      </LuminaPageShell>
    );

  if (error || !college) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <LuminaPageShell maxWidth="page" dock={false}>
        <div className="rounded-[32px] border border-red-200 bg-red-50 p-6 text-red-700">
          <EmptyState
            title={missing ? "College not found" : "Something went wrong"}
            description={
              missing
                ? "This college does not exist or is not verified."
                : error instanceof Error
                  ? error.message
                  : "Please try again."
            }
            icon={<I.Info size={16} />}
            action={
              <Btn tone="trust" onClick={() => router.push("/search")}>
                Back to search
              </Btn>
            }
          />
        </div>
      </LuminaPageShell>
    );
  }

  const saved = (profile?.saved_colleges || []).includes(college.id);
  const comparing = (profile?.compare_list || []).includes(college.id);
  const save = () =>
    toggleSave.mutate(college.id, {
      onSuccess: () => {
        if (!saved) {
          notify("College saved.");
          return;
        }
        notify("Removed from saved colleges.", "info", {
          actionLabel: "Undo",
          onAction: () => toggleSave.mutate(college.id),
        });
      },
    });
  const compare = () =>
    toggleCompare.mutate(college.id, {
      onSuccess: (result) =>
        result && "full" in result && result.full
          ? notify("Up to 5 colleges can be compared.")
          : notify(comparing ? "Removed from comparison." : "Added to comparison."),
    });
  const apply = () => {
    // V4.0 §13: an Information Listing has no online admission — guidance is
    // the only CTA, and /apply must never be reachable from its profile.
    if (college.listing_type === 'information_listing') {
      router.push(`/guides?collegeId=${college.id}`);
      return;
    }
    router.push(`/apply?collegeId=${college.id}`);
  };
  const breadcrumb = (
    <ProfileBreadcrumb
      name={college.name}
      city={college.city}
      state={college.state}
      onShare={async () => {
        try {
          if (navigator.share)
            await navigator.share({ title: college.name, url: window.location.href });
          else {
            await navigator.clipboard.writeText(window.location.href);
            notify("Profile link copied.");
          }
        } catch {
          /* sharing was cancelled */
        }
      }}
    />
  );

  if (!user)
    return (
      <PublicCollegeProfile
        college={college}
        active={active}
        onTab={(tab) => router.push(`/colleges/${encodeURIComponent(params.id)}?tab=${encodeURIComponent(tab)}`, { scroll: false })}
        saved={saved}
        comparing={comparing}
        onSave={save}
        onCompare={compare}
        onApply={apply}
        onSupport={() => router.push(`/guides?collegeId=${college.id}`)}
        breadcrumb={breadcrumb}
        signedIn={Boolean(user)}
      />
    );

  return (
    <LuminaPageShell maxWidth="page" dock={false}>
      <ProfileBreadcrumb
        name={college.name}
        city={college.city}
        state={college.state}
        onShare={async () => {
          try {
            if (navigator.share)
              await navigator.share({ title: college.name, url: window.location.href });
            else {
              await navigator.clipboard.writeText(window.location.href);
              notify("Profile link copied.");
            }
          } catch {
            /* sharing was cancelled */
          }
        }}
      />
      <ProfileHero
        college={college}
        saved={saved}
        comparing={comparing}
        onSave={save}
        onCompare={compare}
        onApply={apply}
        onSupport={() => router.push(`/guides?collegeId=${college.id}`)}
        onGallery={() => setTab("gallery")}
        onTour={() => setTab(CAMPUS_TOUR_TAB)}
        onTab={setTab}
      />
      <ProfileTabs
        active={active}
        onChange={setTab}
        tabs={hasCampusTour(college) ? PROFILE_TABS : PROFILE_TABS.filter((tab) => tab !== CAMPUS_TOUR_TAB)}
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <main role="tabpanel">
          {active === "overview" && <ProfileOverview college={college} onTab={setTab} />}
          {active === "courses" && <CoursesTab college={college} />}
          {active === "admissions" && <AdmissionsTab college={college} />}
          {active === "fees" && <FeesTab college={college} />}
          {active === "placements" && <PlacementsTab college={college} />}
          {active === "campus" && <CampusTab college={college} />}
          {active === CAMPUS_TOUR_TAB && <CampusTourSection college={college} />}
          {active === "guides" && <StudentGuidesTab collegeID={college.id} />}
          {active === "reviews" && <ReviewsTab college={college} />}
          {active === "scholarships" && <ScholarshipsTab college={college} />}
          {active === "gallery" && <ProfileGallery photos={college.photos || []} />}
        </main>
        <ProfileSidebar
          college={college}
          onApply={apply}
          onCompare={compare}
          onSave={save}
          onSupport={() => router.push(`/guides?collegeId=${college.id}`)}
        />
      </div>
    </LuminaPageShell>
  );
}
